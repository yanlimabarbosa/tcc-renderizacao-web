import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { experimentPages } from "../packages/core/src/index";

type StrategySlug = "csr" | "ssr" | "ssg";
type PageSlug = "home" | "detail" | "search";

interface StrategyConfig {
  slug: StrategySlug;
  port: number;
  baseUrl: string;
  appRoot: string;
  appDir: string;
  expectsInitialContent: boolean;
}

const rootDir = resolve(fileURLToPath(new URL("..", import.meta.url)));
const strategies: StrategyConfig[] = [
  {
    slug: "csr",
    port: 4173,
    baseUrl: "http://127.0.0.1:4173",
    appRoot: join(rootDir, "apps/csr-next"),
    appDir: join(rootDir, "apps/csr-next/app"),
    expectsInitialContent: false
  },
  {
    slug: "ssr",
    port: 4174,
    baseUrl: "http://127.0.0.1:4174",
    appRoot: join(rootDir, "apps/ssr-next"),
    appDir: join(rootDir, "apps/ssr-next/app"),
    expectsInitialContent: true
  },
  {
    slug: "ssg",
    port: 4175,
    baseUrl: "http://127.0.0.1:4175",
    appRoot: join(rootDir, "apps/ssg-next"),
    appDir: join(rootDir, "apps/ssg-next/app"),
    expectsInitialContent: true
  }
];

const expectedContentByPage: Record<PageSlug, string> = {
  home: "Portais leves ganham prioridade",
  detail: "Especialistas defendem",
  search: 'Resultados para "desempenho"'
};

function parseArgs(argv: string[]) {
  const args = new Map<string, string | boolean>();

  for (const item of argv) {
    if (item.startsWith("--")) {
      const [key, rawValue] = item.slice(2).split("=");
      if (key) {
        args.set(key, rawValue ?? true);
      }
    }
  }

  return args;
}

function getStringArg(args: Map<string, string | boolean>, key: string) {
  const value = args.get(key);
  return typeof value === "string" ? value : undefined;
}

function normalizeBaseUrl(value: string) {
  return value.replace(/\/+$/, "");
}

function getStrategyBaseUrl(args: Map<string, string | boolean>, strategy: StrategyConfig) {
  return normalizeBaseUrl(getStringArg(args, `base-${strategy.slug}`) ?? strategy.baseUrl);
}

async function readTextFiles(dir: string): Promise<Array<{ path: string; text: string }>> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);

      if (entry.isDirectory()) {
        if ([".next", "node_modules", "public"].includes(entry.name)) {
          return [];
        }

        return readTextFiles(path);
      }

      if (!/\.(json|ts|tsx|css)$/.test(entry.name)) {
        return [];
      }

      return [{ path, text: await readFile(path, "utf8") }];
    })
  );

  return files.flat();
}

function stripScriptsAndStyles(html: string) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
}

function visibleText(htmlWithoutScripts: string) {
  return htmlWithoutScripts
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function getPagePath(pageSlug: PageSlug) {
  const page = experimentPages.find((item) => item.slug === pageSlug);
  if (!page) {
    throw new Error(`Pagina experimental desconhecida: ${pageSlug}`);
  }

  return page.path;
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
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    await new Promise((resolveSleep) => setTimeout(resolveSleep, 500));
  }

  throw new Error(`Timeout aguardando ${url}: ${String(lastError)}`);
}

function assertCondition(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

async function validateCode() {
  const appFiles = (await Promise.all(strategies.map((strategy) => readTextFiles(strategy.appRoot)))).flat();
  const appText = appFiles.map((file) => file.text).join("\n");

  assertCondition(!appText.includes("@tcc-rendering/ui"), "Apps ainda importam ou dependem de @tcc-rendering/ui.");

  const csrClientPortal = await readFile(join(rootDir, "apps/csr-next/app/ClientPortal.tsx"), "utf8");
  assertCondition(csrClientPortal.startsWith('"use client";'), "CSR precisa manter ClientPortal como componente client-side.");

  for (const strategy of strategies.filter((item) => item.slug !== "csr")) {
    const files = await readTextFiles(strategy.appDir);
    const nonProbeText = files
      .filter((file) => !file.path.endsWith("InteractionProbe.tsx"))
      .map((file) => file.text)
      .join("\n");
    const text = files.map((file) => file.text).join("\n");
    const interactionProbe = files.find((file) => file.path.endsWith("InteractionProbe.tsx"));

    assertCondition(
      !nonProbeText.includes('"use client"') && !nonProbeText.includes('"use client";'),
      `${strategy.slug.toUpperCase()} so pode conter "use client" no probe minimo de interacao.`
    );
    assertCondition(
      Boolean(interactionProbe?.text.startsWith('"use client";')),
      `${strategy.slug.toUpperCase()} precisa ter probe client-side minimo e local para coleta de INP.`
    );
    assertCondition(!text.includes("ClientPortal"), `${strategy.slug.toUpperCase()} nao pode usar ClientPortal.`);
    assertCondition(text.includes("data-tcc-render=\"server\""), `${strategy.slug.toUpperCase()} precisa renderizar o shell server-side local.`);
  }
}

async function validateInitialHtml(args: Map<string, string | boolean>) {
  await waitForUrl(getStringArg(args, "api-health-url") ?? "http://127.0.0.1:4180/health");

  for (const strategy of strategies) {
    const baseUrl = getStrategyBaseUrl(args, strategy);
    await waitForUrl(baseUrl);

    for (const page of experimentPages) {
      const pageSlug = page.slug as PageSlug;
      const url = new URL(getPagePath(pageSlug), baseUrl).toString();
      const response = await fetch(url, { headers: { accept: "text/html", "cache-control": "no-cache" } });
      const html = await response.text();
      const text = visibleText(stripScriptsAndStyles(html));
      const expectedContent = expectedContentByPage[pageSlug];
      const hasExpectedContent = text.includes(expectedContent);

      assertCondition(response.ok, `${strategy.slug}/${pageSlug} retornou HTTP ${response.status}.`);

      if (strategy.expectsInitialContent) {
        assertCondition(
          hasExpectedContent,
          `${strategy.slug}/${pageSlug} deveria conter "${expectedContent}" no HTML inicial.`
        );
        assertCondition(
          html.includes('data-tcc-render="server"'),
          `${strategy.slug}/${pageSlug} deveria conter marcador server-side no HTML.`
        );
      } else {
        assertCondition(
          !hasExpectedContent,
          `CSR/${pageSlug} contem conteudo util no HTML inicial; isso contamina o CSR puro.`
        );
      }
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  await validateCode();

  if (!args.has("no-http")) {
    await validateInitialHtml(args);
  }

  if (existsSync(join(rootDir, "packages/ui"))) {
    console.log("Pacote @tcc-rendering/ui ainda existe no workspace, mas nao e usado pelos apps do experimento.");
  }

  console.log("Validacao metodologica concluida com sucesso.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
