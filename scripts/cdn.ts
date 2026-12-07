import { spawnSync } from "node:child_process";

type Command = "validate" | "lighthouse" | "interactions" | "advantages";

const defaultApiUrl = "https://api.18.218.28.241.nip.io";
const defaultBaseUrls = {
  csr: "https://d1jk1sq2l1hfr.cloudfront.net",
  ssr: "https://d124ln2d5iqnpk.cloudfront.net",
  ssg: "https://d2ofdygbcqq4c3.cloudfront.net"
};

function parseArgs(argv: string[]) {
  const args = new Map<string, string | boolean>();
  const passthrough: string[] = [];

  for (const item of argv) {
    if (!item.startsWith("--")) {
      passthrough.push(item);
      continue;
    }

    const [key, rawValue] = item.slice(2).split("=");
    if (key) {
      args.set(key, rawValue ?? true);
    }

    if (!["api-url", "base-csr", "base-ssr", "base-ssg", "label"].includes(key ?? "")) {
      passthrough.push(item);
    }
  }

  return { args, passthrough };
}

function getStringArg(args: Map<string, string | boolean>, key: string) {
  const value = args.get(key);
  return typeof value === "string" ? value : undefined;
}

function hasArg(argv: string[], key: string) {
  return argv.some((item) => item === `--${key}` || item.startsWith(`--${key}=`));
}

function normalizeBaseUrl(value: string) {
  return value.replace(/\/+$/, "");
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function runTsx(script: string, args: string[]) {
  const result = spawnSync("tsx", [script, ...args], {
    encoding: "utf8",
    stdio: "inherit"
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function main() {
  const [rawCommand, ...rawArgs] = process.argv.slice(2);
  const command = rawCommand as Command | undefined;

  if (!command || !["validate", "lighthouse", "interactions", "advantages"].includes(command)) {
    throw new Error(
      "Use: tsx scripts/cdn.ts validate|lighthouse|interactions|advantages [--base-csr=...] [--base-ssr=...] [--base-ssg=...] [collector args]"
    );
  }

  const { args, passthrough } = parseArgs(rawArgs);
  const apiUrl = normalizeBaseUrl(getStringArg(args, "api-url") ?? process.env.TCC_CDN_API_URL ?? defaultApiUrl);
  const resultLabel = getStringArg(args, "label") ?? "aws-cdn";
  const baseArgs = [
    `--api-health-url=${apiUrl}/health`,
    `--base-csr=${normalizeBaseUrl(getStringArg(args, "base-csr") ?? process.env.TCC_CDN_BASE_CSR ?? defaultBaseUrls.csr)}`,
    `--base-ssr=${normalizeBaseUrl(getStringArg(args, "base-ssr") ?? process.env.TCC_CDN_BASE_SSR ?? defaultBaseUrls.ssr)}`,
    `--base-ssg=${normalizeBaseUrl(getStringArg(args, "base-ssg") ?? process.env.TCC_CDN_BASE_SSG ?? defaultBaseUrls.ssg)}`
  ];

  if (command === "validate") {
    runTsx("scripts/validate-experiment.ts", [...baseArgs, ...passthrough]);
    return;
  }

  if (command === "lighthouse") {
    const mode = getStringArg(args, "mode") ?? "pilot";
    const output = hasArg(passthrough, "output")
      ? []
      : [`--output=resultados/${timestamp()}-${resultLabel}-lighthouse-${mode}`];
    runTsx("scripts/collect-lighthouse.ts", [
      "--no-start",
      ...baseArgs,
      `--api-origins=${apiUrl}`,
      ...output,
      ...passthrough
    ]);
    return;
  }

  if (command === "interactions") {
    const mode = getStringArg(args, "mode") ?? "pilot";
    const output = hasArg(passthrough, "output")
      ? []
      : [`--output=resultados/${timestamp()}-${resultLabel}-interactions-${mode}`];
    runTsx("scripts/collect-interactions.ts", [...baseArgs, ...output, ...passthrough]);
    return;
  }

  const output = hasArg(passthrough, "output")
    ? []
    : [`--output=resultados/${timestamp()}-${resultLabel}-advantages`];
  runTsx("scripts/collect-practical-advantages.ts", [...baseArgs, ...output, ...passthrough]);
}

main();
