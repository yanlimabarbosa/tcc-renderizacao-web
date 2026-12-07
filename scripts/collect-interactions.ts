import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "chrome-launcher";
import { experimentPages, networkProfiles } from "../packages/core/src/index";

type Mode = "pilot" | "full";
type StrategySlug = "csr" | "ssr" | "ssg";
type PageSlug = "home" | "detail" | "search";
type NetworkSlug = "wifi" | "4g" | "4g-lento" | "3g" | "3g-lento";
type InteractionKind = "probe" | "functional";

interface StrategyConfig {
  slug: StrategySlug;
  label: string;
  port: number;
  baseUrl: string;
}

interface ThrottlingConfig {
  downloadMbps: number;
  uploadMbps: number;
  latencyMs: number;
  downloadThroughputBytes: number;
  uploadThroughputBytes: number;
  cpuSlowdownMultiplier: number;
}

interface InteractionSummary {
  inp: number | null;
  interactionCount: number;
  eventCount: number;
  worstInteractionId: number | null;
  worstEventName: string | null;
  worstEventDuration: number | null;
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
  interactionName: string;
  metrics: {
    inp: number | null;
    interactionCompletionMs: number | null;
  };
  interaction: InteractionSummary;
  environment: {
    nodeVersion: string;
    chromeVersion: string;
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

type JsonObject = Record<string, unknown>;

interface CdpMessage {
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: {
    message?: string;
  };
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const chromePath = "/usr/bin/google-chrome";
const observerStorageKey = "__tccInteractionEvents";

const strategies: StrategyConfig[] = [
  { slug: "csr", label: "Client-Side Rendering", port: 4173, baseUrl: "http://127.0.0.1:4173" },
  { slug: "ssr", label: "Server-Side Rendering", port: 4174, baseUrl: "http://127.0.0.1:4174" },
  { slug: "ssg", label: "Static Site Generation", port: 4175, baseUrl: "http://127.0.0.1:4175" }
];

const observerScript = `
(() => {
  if (window.__tccInteractionObserverInstalled) {
    return;
  }

  window.__tccInteractionObserverInstalled = true;
  const storageKey = ${JSON.stringify(observerStorageKey)};
  const seen = new Set();

  function readEvents() {
    try {
      const value = window.localStorage.getItem(storageKey);
      return value ? JSON.parse(value) : [];
    } catch {
      return [];
    }
  }

  function writeEvents(events) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(events.slice(-500)));
    } catch {
    }
  }

  function storeEvent(entry) {
    if (!entry || !entry.interactionId || entry.interactionId <= 0) {
      return;
    }

    const key = [entry.interactionId, entry.name, Math.round(entry.startTime), Math.round(entry.duration)].join(":");
    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    const events = readEvents();
    events.push({
      name: entry.name,
      interactionId: entry.interactionId,
      startTime: entry.startTime,
      duration: entry.duration,
      processingStart: entry.processingStart,
      processingEnd: entry.processingEnd,
      startPathname: window.location.pathname,
      startSearch: window.location.search,
      recordedAt: Date.now()
    });
    writeEvents(events);
  }

  function flushBufferedEvents() {
    try {
      performance.getEntriesByType("event").forEach(storeEvent);
    } catch {
    }
  }

  window.__tccFlushInteractionEvents = flushBufferedEvents;

  try {
    new PerformanceObserver((list) => {
      list.getEntries().forEach(storeEvent);
    }).observe({ type: "event", buffered: true, durationThreshold: 0 });
  } catch {
  }

  window.addEventListener("pagehide", flushBufferedEvents, { capture: true });
  window.addEventListener("visibilitychange", flushBufferedEvents, { capture: true });
})();
`;

class CdpSession {
  private commandId = 0;
  private callbacks = new Map<
    number,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
    }
  >();
  private handlers = new Map<string, Array<(params: unknown) => void>>();

  private constructor(private readonly socket: WebSocket) {}

  static async connect(webSocketDebuggerUrl: string) {
    const socket = new WebSocket(webSocketDebuggerUrl);
    await new Promise<void>((resolveOpen, rejectOpen) => {
      socket.addEventListener("open", () => resolveOpen(), { once: true });
      socket.addEventListener("error", () => rejectOpen(new Error("Failed to open Chrome DevTools socket")), {
        once: true
      });
    });

    const session = new CdpSession(socket);
    socket.addEventListener("message", (event) => session.handleMessage(String(event.data)));
    socket.addEventListener("close", () => session.rejectPending(new Error("Chrome DevTools socket closed")));
    return session;
  }

  on(method: string, handler: (params: unknown) => void) {
    this.handlers.set(method, [...(this.handlers.get(method) ?? []), handler]);
  }

  waitForEvent(method: string, timeoutMs = 60_000) {
    return new Promise<unknown>((resolveEvent, rejectEvent) => {
      const timeout = setTimeout(() => {
        rejectEvent(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);

      const handler = (params: unknown) => {
        clearTimeout(timeout);
        resolveEvent(params);
      };

      this.on(method, handler);
    });
  }

  async send<T = JsonObject>(method: string, params: JsonObject = {}) {
    const id = ++this.commandId;
    const payload = JSON.stringify({ id, method, params });

    const result = await new Promise<unknown>((resolveCommand, rejectCommand) => {
      this.callbacks.set(id, { resolve: resolveCommand, reject: rejectCommand });
      this.socket.send(payload);
    });

    return result as T;
  }

  close() {
    this.socket.close();
  }

  private handleMessage(raw: string) {
    const message = JSON.parse(raw) as CdpMessage;

    if (message.id) {
      const callback = this.callbacks.get(message.id);
      if (!callback) {
        return;
      }

      this.callbacks.delete(message.id);
      if (message.error) {
        callback.reject(new Error(message.error.message ?? "CDP command failed"));
      } else {
        callback.resolve(message.result);
      }
      return;
    }

    if (message.method) {
      for (const handler of this.handlers.get(message.method) ?? []) {
        handler(message.params);
      }
    }
  }

  private rejectPending(error: Error) {
    for (const callback of this.callbacks.values()) {
      callback.reject(error);
    }
    this.callbacks.clear();
  }
}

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
      const response = await fetch(url);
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

function getThrottling(networkSlug: NetworkSlug): ThrottlingConfig {
  const profile = networkProfiles.find((item) => item.slug === networkSlug);

  if (!profile) {
    throw new Error(`Unknown network profile: ${networkSlug}`);
  }

  return {
    downloadMbps: profile.downloadMbps,
    uploadMbps: profile.uploadMbps,
    latencyMs: profile.latencyMs,
    downloadThroughputBytes: Math.round((profile.downloadMbps * 1024 * 1024) / 8),
    uploadThroughputBytes: Math.round((profile.uploadMbps * 1024 * 1024) / 8),
    cpuSlowdownMultiplier: 4
  };
}

function getPagePath(pageSlug: PageSlug) {
  const page = experimentPages.find((item) => item.slug === pageSlug);
  if (!page) {
    throw new Error(`Unknown page: ${pageSlug}`);
  }

  return page.path;
}

function getNetworkProfileLabel(networkSlug: NetworkSlug) {
  return networkProfiles.find((item) => item.slug === networkSlug)?.label ?? networkSlug;
}

function roundMetric(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? Number(value.toFixed(2)) : null;
}

function slugForFile(parts: string[]) {
  return parts.join("__").replace(/[^a-z0-9_.-]+/gi, "-");
}

async function createCdpPage(port: number) {
  const createResponse = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
  const target = (await createResponse.json()) as { webSocketDebuggerUrl?: string };

  if (!target.webSocketDebuggerUrl) {
    throw new Error("Chrome did not return a page WebSocket URL");
  }

  return CdpSession.connect(target.webSocketDebuggerUrl);
}

async function evaluate<T>(session: CdpSession, expression: string) {
  const response = await session.send<{
    result?: {
      value?: T;
    };
    exceptionDetails?: unknown;
  }>("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true
  });

  if (response.exceptionDetails) {
    throw new Error(`Evaluation failed: ${expression}`);
  }

  return response.result?.value as T;
}

async function waitForFunction(session: CdpSession, expression: string, timeoutMs = 60_000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const passed = await evaluate<boolean>(session, `Boolean(${expression})`);
      if (passed) {
        return;
      }
    } catch {
    }

    await sleep(250);
  }

  throw new Error(`Timed out waiting for condition: ${expression}`);
}

async function clickSelector(session: CdpSession, selector: string) {
  const missingMessage = `Missing selector: ${selector}`;
  const point = await evaluate<{ x: number; y: number }>(
    session,
    `(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) {
        throw new Error(${JSON.stringify(missingMessage)});
      }
      element.scrollIntoView({ block: "center", inline: "center" });
      const rect = element.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`
  );

  await sleep(150);
  await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  await session.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: point.x,
    y: point.y,
    button: "left",
    clickCount: 1
  });
  await session.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: point.x,
    y: point.y,
    button: "left",
    clickCount: 1
  });
}

async function typeText(session: CdpSession, text: string) {
  for (const char of text) {
    await session.send("Input.dispatchKeyEvent", {
      type: "char",
      text: char,
      unmodifiedText: char
    });
    await sleep(30);
  }
}

async function navigateAndWait(session: CdpSession, url: string, page: PageSlug) {
  const loadPromise = session.waitForEvent("Page.loadEventFired", 90_000);
  await session.send("Page.navigate", { url });
  await loadPromise;
  await waitForFunction(session, `document.querySelector('[data-tcc-view="${page}"]') !== null`, 90_000);

  const targetUrl = new URL(url);
  const initialPathQuery = targetUrl.pathname.startsWith("/buscar/")
    ? decodeURIComponent(targetUrl.pathname.replace(/^\/buscar\/?/, "")).trim()
    : "";
  const initialQuery = initialPathQuery || targetUrl.searchParams.get("q");
  if (page === "search" && initialQuery) {
    await waitForFunction(
      session,
      `document.body.innerText.includes(${JSON.stringify(`Resultados para "${initialQuery}"`)})`,
      180_000
    );
  }
}

async function resetInteractionStorage(session: CdpSession) {
  await evaluate(session, `window.localStorage.setItem(${JSON.stringify(observerStorageKey)}, "[]")`);
}

async function readInteractionSummary(session: CdpSession) {
  await evaluate(session, `window.__tccFlushInteractionEvents?.()`);

  return evaluate<InteractionSummary>(
    session,
    `(() => {
      const events = JSON.parse(window.localStorage.getItem(${JSON.stringify(observerStorageKey)}) || "[]");
      const interactions = new Map();
      for (const event of events) {
        if (!event.interactionId || event.interactionId <= 0) {
          continue;
        }
        const current = interactions.get(event.interactionId) || {
          duration: 0,
          name: null
        };
        if (Number(event.duration) >= current.duration) {
          current.duration = Number(event.duration);
          current.name = String(event.name || "");
        }
        interactions.set(event.interactionId, current);
      }
      let worstInteractionId = null;
      let worstEventName = null;
      let worstEventDuration = null;
      let inp = null;
      for (const [interactionId, value] of interactions.entries()) {
        if (inp === null || value.duration > inp) {
          inp = value.duration;
          worstInteractionId = interactionId;
          worstEventName = value.name;
          worstEventDuration = value.duration;
        }
      }
      return {
        inp,
        interactionCount: interactions.size,
        eventCount: events.length,
        worstInteractionId,
        worstEventName,
        worstEventDuration
      };
    })()`
  );
}

async function runProbeInteraction(session: CdpSession) {
  const startedAt = Date.now();

  await clickSelector(session, '[data-tcc-interaction-probe="true"]');
  await waitForFunction(
    session,
    `document.querySelector('[data-tcc-interaction-probe="true"][data-tcc-interaction-count="1"]') !== null`
  );

  return {
    interactionName: "client-interaction-probe",
    interactionCompletionMs: Date.now() - startedAt
  };
}

async function runFunctionalInteraction(session: CdpSession, page: PageSlug) {
  const startedAt = Date.now();

  if (page === "home") {
    const categorySlug = await evaluate<string>(
      session,
      `(() => {
        const element = document.querySelector('[data-tcc-category]:not([data-tcc-category="all"])');
        if (!element) {
          throw new Error("Missing category link");
        }
        return element.getAttribute("data-tcc-category");
      })()`
    );

    await clickSelector(session, `[data-tcc-category="${categorySlug}"]`);
    await waitForFunction(
      session,
      `(() => {
        return window.location.pathname === ${JSON.stringify(`/categoria/${categorySlug}`)} &&
          document.querySelector(${JSON.stringify(`[data-tcc-category="${categorySlug}"].is-active`)}) !== null;
      })()`,
      180_000
    );

    return {
      interactionName: "category-filter",
      interactionCompletionMs: Date.now() - startedAt
    };
  }

  if (page === "search") {
    await clickSelector(session, '[data-tcc-story-list="true"] [data-tcc-article]');
    await waitForFunction(
      session,
      `(() => {
        return window.location.pathname.startsWith("/noticias/") &&
          document.querySelector('[data-tcc-view="detail"]') !== null;
      })()`,
      180_000
    );

    return {
      interactionName: "search-result-navigation",
      interactionCompletionMs: Date.now() - startedAt
    };
  }

  await clickSelector(session, '[data-tcc-brand="true"]');
  await waitForFunction(
    session,
    `window.location.pathname === "/" &&
      document.querySelector('[data-tcc-view="home"]') !== null`,
    180_000
  );

  return {
    interactionName: "detail-to-home-navigation",
    interactionCompletionMs: Date.now() - startedAt
  };
}

async function runInteraction(session: CdpSession, page: PageSlug, interactionKind: InteractionKind) {
  return interactionKind === "probe" ? runProbeInteraction(session) : runFunctionalInteraction(session, page);
}

async function runMeasurement(params: {
  mode: Mode;
  strategy: StrategyConfig;
  page: PageSlug;
  network: NetworkSlug;
  interactionKind: InteractionKind;
  run: number;
  outputDir: string;
  environment: Measurement["environment"];
}) {
  const pagePath = getPagePath(params.page);
  const url = new URL(pagePath, params.strategy.baseUrl).toString();
  const throttling = params.environment.throttling;
  const startedAt = Date.now();
  const chrome = await launch({
    chromePath,
    chromeFlags: [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--window-size=412,823"
    ],
    logLevel: "silent"
  });

  let session: CdpSession | null = null;
  const measurementTimeout = setTimeout(() => {
    session?.close();
    void chrome.kill();
  }, 240_000);

  try {
    session = await createCdpPage(chrome.port);
    await session.send("Page.enable");
    await session.send("Runtime.enable");
    await session.send("Network.enable");
    await session.send("Page.addScriptToEvaluateOnNewDocument", { source: observerScript });
    await session.send("Emulation.setDeviceMetricsOverride", {
      width: 412,
      height: 823,
      deviceScaleFactor: 1.75,
      mobile: true
    });
    await session.send("Emulation.setCPUThrottlingRate", { rate: throttling.cpuSlowdownMultiplier });
    await session.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: throttling.latencyMs,
      downloadThroughput: throttling.downloadThroughputBytes,
      uploadThroughput: throttling.uploadThroughputBytes
    });

    await navigateAndWait(session, url, params.page);
    await resetInteractionStorage(session);
    await sleep(500);

    const result = await runInteraction(session, params.page, params.interactionKind);
    await sleep(1000);

    const interaction = await readInteractionSummary(session);
    const finalUrl = await evaluate<string>(session, "window.location.href");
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
      finalUrl,
      interactionName: result.interactionName,
      metrics: {
        inp: roundMetric(interaction.inp),
        interactionCompletionMs: roundMetric(result.interactionCompletionMs)
      },
      interaction: {
        ...interaction,
        inp: roundMetric(interaction.inp),
        worstEventDuration: roundMetric(interaction.worstEventDuration)
      },
      environment: params.environment,
      durationMs: Date.now() - startedAt
    };

    await writeFile(
      join(
        params.outputDir,
        "raw",
        `${slugForFile([params.strategy.slug, params.page, params.network, params.interactionKind, String(params.run)])}.json`
      ),
      `${JSON.stringify(measurement, null, 2)}\n`
    );

    return measurement;
  } finally {
    clearTimeout(measurementTimeout);
    session?.close();
    try {
      await chrome.kill();
    } catch {
    }
  }
}

async function runMeasurementWithRetry(
  params: Parameters<typeof runMeasurement>[0],
  retries = 1
): Promise<Measurement> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= retries + 1; attempt += 1) {
    try {
      return await runMeasurement(params);
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(
        `[retry:interaction] ${params.strategy.slug}/${params.page}/${params.network}/${params.interactionKind}/${params.run} attempt=${attempt} error=${message}\n`
      );

      if (attempt <= retries) {
        await sleep(2000);
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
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
    "finalUrl",
    "interactionName",
    "inp",
    "interactionCompletionMs",
    "interactionCount",
    "eventCount",
    "worstInteractionId",
    "worstEventName",
    "worstEventDuration",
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
    item.finalUrl,
    item.interactionName,
    item.metrics.inp,
    item.metrics.interactionCompletionMs,
    item.interaction.interactionCount,
    item.interaction.eventCount,
    item.interaction.worstInteractionId,
    item.interaction.worstEventName,
    item.interaction.worstEventDuration,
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
    const key = `${measurement.strategy}|${measurement.page}|${measurement.network}|${measurement.interactionName}`;
    groups.set(key, [...(groups.get(key) ?? []), measurement]);
  }

  return [...groups.entries()].map(([key, items]) => {
    const [strategy, page, network, interactionName] = key.split("|");
    const metricKeys = ["inp", "interactionCompletionMs"] as const;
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
      interactionName,
      runs: items.length,
      metrics
    };
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const mode = (getStringArg(args, "mode") ?? "pilot") as Mode;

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
  const selectedInteractions = getListArg<InteractionKind>(args, "interactions") ?? ["probe", "functional"];
  const runs = getNumberArg(args, "runs") ?? (mode === "pilot" ? 1 : 5);
  const warmups = getNumberArg(args, "warmups") ?? 1;
  const apiHealthUrl = getStringArg(args, "api-health-url") ?? "http://127.0.0.1:4180/health";
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outputDir = resolve(rootDir, getStringArg(args, "output") ?? `resultados/${timestamp}-interactions-${mode}`);

  await mkdir(join(outputDir, "raw"), { recursive: true });
  await waitForUrl(apiHealthUrl);

  const selectedStrategyConfigs = strategies
    .filter((strategy) => selectedStrategies.includes(strategy.slug))
    .map((strategy) => ({
      ...strategy,
      baseUrl: getStrategyBaseUrl(args, strategy)
    }));
  await Promise.all(selectedStrategyConfigs.map((strategy) => waitForUrl(strategy.baseUrl)));

  const environmentBase = {
    nodeVersion: process.version,
    chromeVersion: readCommand(chromePath, ["--version"]),
    formFactor: "mobile" as const,
    viewport: {
      width: 412,
      height: 823,
      deviceScaleFactor: 1.75
    }
  };

  const manifest = {
    mode,
    createdAt: new Date().toISOString(),
    strategies: selectedStrategies,
    pages: selectedPages,
    networks: selectedNetworks,
    interactions: selectedInteractions,
    runs,
    warmups,
    apiHealthUrl,
    baseUrls: Object.fromEntries(selectedStrategyConfigs.map((strategy) => [strategy.slug, strategy.baseUrl])),
    measurement: "Event Timing API lab interaction collection with duplicated client-side probe",
    scenarioOrder: "interleaved-by-page-network-strategy-per-run",
    outputDir,
    environment: environmentBase
  };

  await writeFile(join(outputDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  const measurements: Measurement[] = [];

  const scenarios = selectedPages.flatMap((page) =>
    selectedNetworks.flatMap((network) =>
      selectedStrategyConfigs.flatMap((strategy) =>
        selectedInteractions.map((interactionKind) => ({
          strategy,
          page,
          network,
          interactionKind,
          environment: {
            ...environmentBase,
            throttling: getThrottling(network)
          }
        }))
      )
    )
  );

  for (let warmup = 1; warmup <= warmups; warmup += 1) {
    for (const scenario of scenarios) {
      process.stdout.write(
        `[warmup:interaction] ${scenario.strategy.slug}/${scenario.page}/${scenario.network}/${scenario.interactionKind}/${warmup}\n`
      );
      await runMeasurementWithRetry({
        mode,
        strategy: scenario.strategy,
        page: scenario.page,
        network: scenario.network,
        interactionKind: scenario.interactionKind,
        run: 0 - warmup,
        outputDir,
        environment: scenario.environment
      });
    }
  }

  for (let run = 1; run <= runs; run += 1) {
    for (const scenario of scenarios) {
      process.stdout.write(
        `[measure:interaction] ${scenario.strategy.slug}/${scenario.page}/${scenario.network}/${scenario.interactionKind}/${run}\n`
      );
      const measurement = await runMeasurementWithRetry({
        mode,
        strategy: scenario.strategy,
        page: scenario.page,
        network: scenario.network,
        interactionKind: scenario.interactionKind,
        run,
        outputDir,
        environment: scenario.environment
      });
      measurements.push(measurement);
      await writeFile(join(outputDir, "metrics.csv"), writeCsv(measurements));
      await writeFile(join(outputDir, "summary.json"), `${JSON.stringify(buildSummary(measurements), null, 2)}\n`);
    }
  }

  await rm(join(outputDir, "tmp"), { recursive: true, force: true });
  await writeFile(join(outputDir, "metrics.csv"), writeCsv(measurements));
  await writeFile(join(outputDir, "summary.json"), `${JSON.stringify(buildSummary(measurements), null, 2)}\n`);
  process.stdout.write(`Done. Interaction results written to ${outputDir}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
