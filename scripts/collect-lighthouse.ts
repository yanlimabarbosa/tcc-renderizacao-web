import { spawn, spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { experimentPages, networkProfiles } from "../packages/core/src/index";

type Mode = "pilot" | "full";
type StrategySlug = "csr" | "ssr" | "ssg";
type PageSlug = "home" | "detail" | "search";
type NetworkSlug = "wifi" | "4g" | "4g-lento" | "3g" | "3g-lento";

interface StrategyConfig {
  slug: StrategySlug;
  label: string;
  port: number;
  startScript: string;
  baseUrl: string;
}

interface ThrottlingConfig {
  downloadMbps: number;
  uploadMbps: number;
  latencyMs: number;
  downloadThroughputKbps: number;
  uploadThroughputKbps: number;
  requestLatencyMs: number;
  rttMs: number;
  cpuSlowdownMultiplier: number;
}

interface Measurement {
  timestamp: string;
  mode: Mode;
  strategy: StrategySlug;
  strategyLabel: string;
  page: PageSlug;
  pagePath: string;
  network: NetworkSlug;
  networkLabel: string;
  run: number;
  url: string;
  finalUrl: string;
  performanceScore: number | null;
  metrics: {
    lcp: number | null;
    inp: number | null;
    cls: number | null;
    fcp: number | null;
    ttfb: number | null;
    tbt: number | null;
    bundleSizeKb: number | null;
    transferredKb: number | null;
  };
  resources: {
    requestCount: number;
    totalTransferKb: number;
    apiRequestCount: number;
    apiTransferKb: number;
    jsTransferKb: number;
    cssTransferKb: number;
    imageTransferKb: number;
  };
  environment: {
    nodeVersion: string;
    chromeVersion: string;
    lighthouseVersion: string;
    formFactor: "mobile";
    viewport: {
      width: number;
      height: number;
      deviceScaleFactor: number;
    };
    throttling: ThrottlingConfig;
  };
  durationMs: number;
}

interface LighthouseAudit {
  numericValue?: number;
}

interface LighthouseNetworkRequest {
  url?: string;
  resourceType?: string;
  transferSize?: number;
}

interface LighthouseResult {
  finalDisplayedUrl?: string;
  finalUrl?: string;
  categories?: {
    performance?: {
      score?: number;
    };
  };
  audits?: Record<
    string,
    LighthouseAudit & {
      details?: {
        items?: LighthouseNetworkRequest[];
      };
    }
  >;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const lighthouseCli = join(rootDir, "node_modules/lighthouse/cli/index.js");
const chromePath = "/usr/bin/google-chrome";

const strategies: StrategyConfig[] = [
  {
    slug: "csr",
    label: "Client-Side Rendering",
    port: 4173,
    startScript: "serve:csr",
    baseUrl: "http://127.0.0.1:4173"
  },
  {
    slug: "ssr",
    label: "Server-Side Rendering",
    port: 4174,
    startScript: "serve:ssr",
    baseUrl: "http://127.0.0.1:4174"
  },
  {
    slug: "ssg",
    label: "Static Site Generation",
    port: 4175,
    startScript: "serve:ssg",
    baseUrl: "http://127.0.0.1:4175"
  }
];

function parseArgs(argv: string[]) {
  const args = new Map<string, string | boolean>();

  for (const item of argv) {
    if (!item.startsWith("--")) {
      continue;
    }

    const [key, rawValue] = item.slice(2).split("=");
    if (key) {
      args.set(key, rawValue ?? true);
    }
  }

  return args;
}

function getStringArg(args: Map<string, string | boolean>, key: string) {
  const value = args.get(key);
  return typeof value === "string" ? value : undefined;
}

function getNumberArg(args: Map<string, string | boolean>, key: string) {
  const value = getStringArg(args, key);
  if (!value) {
    return undefined;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function getListArg<T extends string>(args: Map<string, string | boolean>, key: string) {
  const value = getStringArg(args, key);
  return value ? (value.split(",").map((item) => item.trim()).filter(Boolean) as T[]) : undefined;
}

function normalizeBaseUrl(value: string) {
  return value.replace(/\/+$/, "");
}

function getStrategyBaseUrl(args: Map<string, string | boolean>, strategy: StrategyConfig) {
  return normalizeBaseUrl(getStringArg(args, `base-${strategy.slug}`) ?? strategy.baseUrl);
}

function getApiOrigins(args: Map<string, string | boolean>, apiHealthUrl: string) {
  const values = getListArg<string>(args, "api-origins") ?? getListArg<string>(args, "api-origin") ?? [
    new URL(apiHealthUrl).origin
  ];

  return values.map((value) => new URL(value).origin);
}

function runChecked(command: string, args: string[]) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    encoding: "utf8",
    stdio: "inherit"
  });

  if (result.status !== 0) {
    throw new Error(`Command failed: ${command} ${args.join(" ")}`);
  }
}

function readCommand(command: string, args: string[]) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    encoding: "utf8"
  });

  return result.status === 0 ? result.stdout.trim() : "";
}

function sleep(ms: number) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

async function waitForUrl(url: string, timeoutMs = 180_000) {
  const startedAt = Date.now();
  let lastError: unknown;

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(url, { method: "GET" });
      if (response.ok) {
        return;
      }
    } catch (error) {
      lastError = error;
    }

    await sleep(500);
  }

  throw new Error(`Timed out waiting for ${url}: ${String(lastError)}`);
}

function startServer(strategy: StrategyConfig) {
  const child = spawn("pnpm", [strategy.startScript], {
    cwd: rootDir,
    env: process.env,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"]
  });

  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => process.stdout.write(`[${strategy.slug}] ${chunk}`));
  child.stderr.on("data", (chunk) => process.stderr.write(`[${strategy.slug}] ${chunk}`));

  return child;
}

function stopServer(child: ReturnType<typeof startServer>) {
  if (child.killed || child.exitCode !== null) {
    return;
  }

  if (child.pid) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  } else {
    child.kill("SIGTERM");
  }

  setTimeout(() => {
    if (!child.killed && child.exitCode === null) {
      if (child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
      } else {
        child.kill("SIGKILL");
      }
    }
  }, 2500).unref();
}

function getThrottling(networkSlug: NetworkSlug): ThrottlingConfig {
  const profile = networkProfiles.find((item) => item.slug === networkSlug);

  if (!profile) {
    throw new Error(`Unknown network profile: ${networkSlug}`);
  }

  return {
    downloadMbps: profile.downloadMbps,
    uploadMbps: profile.uploadMbps,
    latencyMs: profile.latencyMs,
    downloadThroughputKbps: Math.round(profile.downloadMbps * 1024),
    uploadThroughputKbps: Math.round(profile.uploadMbps * 1024),
    requestLatencyMs: profile.latencyMs,
    rttMs: profile.latencyMs,
    cpuSlowdownMultiplier: 4
  };
}

function toKb(value: number | null | undefined) {
  return typeof value === "number" ? Number((value / 1024).toFixed(2)) : null;
}

function roundMetric(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? Number(value.toFixed(2)) : null;
}

function getAuditNumeric(lhr: LighthouseResult, key: string) {
  const value = lhr.audits?.[key]?.numericValue;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function extractResources(lhr: LighthouseResult, apiOrigins: string[]) {
  const requests = lhr.audits?.["network-requests"]?.details?.items ?? [];
  const apiOriginSet = new Set(apiOrigins);
  let js = 0;
  let css = 0;
  let image = 0;
  let api = 0;
  let apiRequestCount = 0;
  let total = 0;

  for (const request of requests) {
    const transferSize = Number(request.transferSize ?? 0);
    const resourceType = String(request.resourceType ?? "");
    total += transferSize;

    if (request.url) {
      try {
        const requestUrl = new URL(request.url);

        if (apiOriginSet.has(requestUrl.origin)) {
          api += transferSize;
          apiRequestCount += 1;
        }
      } catch {
      }
    }

    if (resourceType === "Script") {
      js += transferSize;
    } else if (resourceType === "Stylesheet") {
      css += transferSize;
    } else if (resourceType === "Image") {
      image += transferSize;
    }
  }

  return {
    requestCount: requests.length,
    totalTransferKb: toKb(total) ?? 0,
    apiRequestCount,
    apiTransferKb: toKb(api) ?? 0,
    jsTransferKb: toKb(js) ?? 0,
    cssTransferKb: toKb(css) ?? 0,
    imageTransferKb: toKb(image) ?? 0
  };
}

function getNetworkProfileLabel(networkSlug: NetworkSlug) {
  return networkProfiles.find((item) => item.slug === networkSlug)?.label ?? networkSlug;
}

function getPagePath(pageSlug: PageSlug) {
  const page = experimentPages.find((item) => item.slug === pageSlug);
  if (!page) {
    throw new Error(`Unknown page: ${pageSlug}`);
  }

  return page.path;
}

function slugForFile(parts: string[]) {
  return parts.join("__").replace(/[^a-z0-9_.-]+/gi, "-");
}

function rawMeasurementPath(outputDir: string, strategy: StrategySlug, page: PageSlug, network: NetworkSlug, run: number) {
  return join(outputDir, "raw", `${slugForFile([strategy, page, network, String(run)])}.json`);
}

async function readMeasurementIfExists(
  outputDir: string,
  strategy: StrategySlug,
  page: PageSlug,
  network: NetworkSlug,
  run: number
) {
  const rawFile = rawMeasurementPath(outputDir, strategy, page, network, run);

  if (!existsSync(rawFile)) {
    return null;
  }

  return JSON.parse(await readFile(rawFile, "utf8")) as Measurement;
}

async function runLighthouse(params: {
  mode: Mode;
  strategy: StrategyConfig;
  page: PageSlug;
  network: NetworkSlug;
  run: number;
  outputDir: string;
  environment: Measurement["environment"];
  apiOrigins: string[];
}) {
  const pagePath = getPagePath(params.page);
  const url = new URL(pagePath, params.strategy.baseUrl).toString();
  const throttling = params.environment.throttling;
  const tempFile = join(
    params.outputDir,
    "tmp",
    `${slugForFile([params.strategy.slug, params.page, params.network, String(params.run)])}.json`
  );

  await mkdir(dirname(tempFile), { recursive: true });

  const lighthouseArgs = [
    lighthouseCli,
    url,
    "--output=json",
    `--output-path=${tempFile}`,
    "--only-categories=performance",
    "--form-factor=mobile",
    "--screenEmulation.mobile=true",
    "--screenEmulation.width=412",
    "--screenEmulation.height=823",
    "--screenEmulation.deviceScaleFactor=1.75",
    "--throttling-method=devtools",
    `--throttling.rttMs=${throttling.rttMs}`,
    `--throttling.requestLatencyMs=${throttling.requestLatencyMs}`,
    `--throttling.downloadThroughputKbps=${throttling.downloadThroughputKbps}`,
    `--throttling.uploadThroughputKbps=${throttling.uploadThroughputKbps}`,
    `--throttling.throughputKbps=${throttling.downloadThroughputKbps}`,
    `--throttling.cpuSlowdownMultiplier=${throttling.cpuSlowdownMultiplier}`,
    "--chrome-flags=--headless=new --no-sandbox --disable-gpu",
    "--quiet",
    "--disable-full-page-screenshot",
    "--skip-audits=screenshot-thumbnails,final-screenshot,full-page-screenshot"
  ];

  const startedAt = Date.now();
  const result = spawnSync("node", lighthouseArgs, {
    cwd: rootDir,
    env: {
      ...process.env,
      CHROME_PATH: chromePath
    },
    encoding: "utf8"
  });
  const durationMs = Date.now() - startedAt;

  if (result.status !== 0) {
    throw new Error(
      [
        `Lighthouse failed for ${params.strategy.slug}/${params.page}/${params.network}/${params.run}`,
        result.stdout,
        result.stderr
      ]
        .filter(Boolean)
        .join("\n")
    );
  }

  const lhr = JSON.parse(await readFile(tempFile, "utf8")) as LighthouseResult;
  const resources = extractResources(lhr, params.apiOrigins);
  const totalByteWeight = getAuditNumeric(lhr, "total-byte-weight");
  const bundleSizeBytes = (resources.jsTransferKb + resources.cssTransferKb) * 1024;

  const measurement: Measurement = {
    timestamp: new Date().toISOString(),
    mode: params.mode,
    strategy: params.strategy.slug,
    strategyLabel: params.strategy.label,
    page: params.page,
    pagePath,
    network: params.network,
    networkLabel: getNetworkProfileLabel(params.network),
    run: params.run,
    url,
    finalUrl: lhr.finalDisplayedUrl ?? lhr.finalUrl ?? url,
    performanceScore:
      typeof lhr.categories?.performance?.score === "number"
        ? Number((lhr.categories.performance.score * 100).toFixed(2))
        : null,
    metrics: {
      lcp: roundMetric(getAuditNumeric(lhr, "largest-contentful-paint")),
      inp: roundMetric(getAuditNumeric(lhr, "interaction-to-next-paint")),
      cls: roundMetric(getAuditNumeric(lhr, "cumulative-layout-shift")),
      fcp: roundMetric(getAuditNumeric(lhr, "first-contentful-paint")),
      ttfb: roundMetric(
        getAuditNumeric(lhr, "server-response-time") ?? getAuditNumeric(lhr, "time-to-first-byte")
      ),
      tbt: roundMetric(getAuditNumeric(lhr, "total-blocking-time")),
      bundleSizeKb: toKb(bundleSizeBytes),
      transferredKb: toKb(totalByteWeight) ?? resources.totalTransferKb
    },
    resources,
    environment: params.environment,
    durationMs
  };

  await writeFile(
    rawMeasurementPath(params.outputDir, params.strategy.slug, params.page, params.network, params.run),
    `${JSON.stringify(measurement, null, 2)}\n`
  );

  await rm(tempFile, { force: true });

  return measurement;
}

function csvEscape(value: unknown) {
  if (value === null || value === undefined) {
    return "";
  }

  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function writeCsv(measurements: Measurement[]) {
  const headers = [
    "timestamp",
    "mode",
    "strategy",
    "page",
    "network",
    "run",
    "url",
    "performanceScore",
    "lcp",
    "inp",
    "cls",
    "fcp",
    "ttfb",
    "tbt",
    "bundleSizeKb",
    "transferredKb",
    "requestCount",
    "apiRequestCount",
    "apiTransferKb",
    "jsTransferKb",
    "cssTransferKb",
    "imageTransferKb",
    "durationMs"
  ];

  const rows = measurements.map((item) => [
    item.timestamp,
    item.mode,
    item.strategy,
    item.page,
    item.network,
    item.run,
    item.url,
    item.performanceScore,
    item.metrics.lcp,
    item.metrics.inp,
    item.metrics.cls,
    item.metrics.fcp,
    item.metrics.ttfb,
    item.metrics.tbt,
    item.metrics.bundleSizeKb,
    item.metrics.transferredKb,
    item.resources.requestCount,
    item.resources.apiRequestCount,
    item.resources.apiTransferKb,
    item.resources.jsTransferKb,
    item.resources.cssTransferKb,
    item.resources.imageTransferKb,
    item.durationMs
  ]);

  return [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\n") + "\n";
}

function median(values: number[]) {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2) {
    return sorted[middle] ?? null;
  }

  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function buildSummary(measurements: Measurement[]) {
  const groups = new Map<string, Measurement[]>();

  for (const measurement of measurements) {
    const key = `${measurement.strategy}|${measurement.page}|${measurement.network}`;
    groups.set(key, [...(groups.get(key) ?? []), measurement]);
  }

  return [...groups.entries()].map(([key, items]) => {
    const [strategy, page, network] = key.split("|");
    const metricKeys = ["lcp", "inp", "cls", "fcp", "ttfb", "tbt", "bundleSizeKb", "transferredKb"] as const;
    const metrics = Object.fromEntries(
      metricKeys.map((metricKey) => {
        const values = items
          .map((item) => item.metrics[metricKey])
          .filter((value): value is number => typeof value === "number");

        return [
          metricKey,
          {
            count: values.length,
            average: roundMetric(average(values)),
            median: roundMetric(median(values)),
            min: roundMetric(values.length ? Math.min(...values) : null),
            max: roundMetric(values.length ? Math.max(...values) : null)
          }
        ];
      })
    );

    return {
      strategy,
      page,
      network,
      runs: items.length,
      metrics
    };
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const mode = (getStringArg(args, "mode") ?? "pilot") as Mode;
  const shouldStartServers = !args.has("no-start");
  const shouldResume = args.has("resume");
  const apiHealthUrl = getStringArg(args, "api-health-url") ?? "http://127.0.0.1:4180/health";

  if (mode !== "pilot" && mode !== "full") {
    throw new Error("--mode must be pilot or full");
  }

  if (!existsSync(chromePath)) {
    throw new Error(`Chrome not found at ${chromePath}`);
  }

  if (args.has("build")) {
    runChecked("pnpm", ["build"]);
  }

  const selectedStrategies =
    getListArg<StrategySlug>(args, "strategies") ?? strategies.map((strategy) => strategy.slug);
  const selectedPages =
    getListArg<PageSlug>(args, "pages") ??
    (mode === "pilot" ? ["home"] : (experimentPages.map((page) => page.slug) as PageSlug[]));
  const selectedNetworks =
    getListArg<NetworkSlug>(args, "networks") ??
    (mode === "pilot" ? ["4g-lento"] : (networkProfiles.map((network) => network.slug) as NetworkSlug[]));
  const runs = getNumberArg(args, "runs") ?? (mode === "pilot" ? 1 : 5);
  const warmups = getNumberArg(args, "warmups") ?? 1;
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outputDir = resolve(rootDir, getStringArg(args, "output") ?? `resultados/${timestamp}-${mode}`);
  const apiOrigins = getApiOrigins(args, apiHealthUrl);

  await mkdir(join(outputDir, "raw"), { recursive: true });

  const environmentBase = {
    nodeVersion: process.version,
    chromeVersion: readCommand(chromePath, ["--version"]),
    lighthouseVersion: readCommand("node", [
      "-e",
      "import('lighthouse/package.json', { with: { type: 'json' } }).then((m) => console.log(m.default.version))"
    ]),
    formFactor: "mobile" as const,
    viewport: {
      width: 412,
      height: 823,
      deviceScaleFactor: 1.75
    }
  };

  const selectedStrategyConfigs = strategies
    .filter((strategy) => selectedStrategies.includes(strategy.slug))
    .map((strategy) => ({
      ...strategy,
      baseUrl: getStrategyBaseUrl(args, strategy)
    }));
  const servers = shouldStartServers
    ? selectedStrategyConfigs.map((strategy) => ({
        strategy,
        child: startServer(strategy)
      }))
    : [];

  const cleanup = () => {
    for (const server of servers) {
      stopServer(server.child);
    }
  };

  process.on("SIGINT", () => {
    cleanup();
    process.exit(130);
  });
  process.on("SIGTERM", () => {
    cleanup();
    process.exit(143);
  });

  try {
    await waitForUrl(apiHealthUrl);
    await Promise.all(selectedStrategyConfigs.map((strategy) => waitForUrl(strategy.baseUrl)));

    const manifest = {
      mode,
      createdAt: new Date().toISOString(),
      resume: shouldResume,
      strategies: selectedStrategies,
      pages: selectedPages,
      networks: selectedNetworks,
      runs,
      warmups,
      apiHealthUrl,
      apiOrigins,
      baseUrls: Object.fromEntries(selectedStrategyConfigs.map((strategy) => [strategy.slug, strategy.baseUrl])),
      startMode: shouldStartServers ? "local-child-processes" : "external-services",
      scenarioOrder: "interleaved-by-page-network-strategy-per-run",
      environment: environmentBase,
      outputDir
    };

    await writeFile(join(outputDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

    const scenarios = selectedPages.flatMap((page) =>
      selectedNetworks.flatMap((network) =>
        selectedStrategyConfigs.map((strategy) => ({
          strategy,
          page,
          network,
          environment: {
            ...environmentBase,
            throttling: getThrottling(network)
          }
        }))
      )
    );

    const measurements: Measurement[] = [];

    if (shouldResume) {
      for (let run = 1; run <= runs; run += 1) {
        for (const scenario of scenarios) {
          const existing = await readMeasurementIfExists(
            outputDir,
            scenario.strategy.slug,
            scenario.page,
            scenario.network,
            run
          );

          if (existing) {
            measurements.push(existing);
          }
        }
      }

      if (measurements.length > 0) {
        await writeFile(join(outputDir, "metrics.csv"), writeCsv(measurements));
        await writeFile(join(outputDir, "summary.json"), `${JSON.stringify(buildSummary(measurements), null, 2)}\n`);
      }
    }

    for (let warmup = 1; warmup <= warmups; warmup += 1) {
      for (const scenario of scenarios) {
        if (
          shouldResume &&
          existsSync(rawMeasurementPath(outputDir, scenario.strategy.slug, scenario.page, scenario.network, 0 - warmup))
        ) {
          process.stdout.write(`[skip:warmup] ${scenario.strategy.slug}/${scenario.page}/${scenario.network}/${warmup}\n`);
          continue;
        }

        process.stdout.write(`[warmup] ${scenario.strategy.slug}/${scenario.page}/${scenario.network}/${warmup}\n`);
        await runLighthouse({
          mode,
          strategy: scenario.strategy,
          page: scenario.page,
          network: scenario.network,
          run: 0 - warmup,
          outputDir,
          environment: scenario.environment,
          apiOrigins
        });
      }
    }

    for (let run = 1; run <= runs; run += 1) {
      for (const scenario of scenarios) {
        if (
          shouldResume &&
          existsSync(rawMeasurementPath(outputDir, scenario.strategy.slug, scenario.page, scenario.network, run))
        ) {
          process.stdout.write(`[skip:measure] ${scenario.strategy.slug}/${scenario.page}/${scenario.network}/${run}\n`);
          continue;
        }

        process.stdout.write(`[measure] ${scenario.strategy.slug}/${scenario.page}/${scenario.network}/${run}\n`);
        const measurement = await runLighthouse({
          mode,
          strategy: scenario.strategy,
          page: scenario.page,
          network: scenario.network,
          run,
          outputDir,
          environment: scenario.environment,
          apiOrigins
        });
        measurements.push(measurement);
        await writeFile(join(outputDir, "metrics.csv"), writeCsv(measurements));
        await writeFile(join(outputDir, "summary.json"), `${JSON.stringify(buildSummary(measurements), null, 2)}\n`);
      }
    }

    await rm(join(outputDir, "tmp"), { recursive: true, force: true });
    await writeFile(join(outputDir, "metrics.csv"), writeCsv(measurements));
    await writeFile(join(outputDir, "summary.json"), `${JSON.stringify(buildSummary(measurements), null, 2)}\n`);
    process.stdout.write(`Done. Results written to ${outputDir}\n`);
  } finally {
    cleanup();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
