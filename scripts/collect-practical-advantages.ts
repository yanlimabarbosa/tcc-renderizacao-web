import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { performance } from "node:perf_hooks";
import { experimentPages } from "../packages/core/src/index";

type StrategySlug = "csr" | "ssr" | "ssg";
type PageSlug = "home" | "detail" | "search";

interface StrategyConfig {
  slug: StrategySlug;
  label: string;
  port: number;
  baseUrl: string;
}

interface HtmlMetric {
  timestamp: string;
  strategy: StrategySlug;
  page: PageSlug;
  url: string;
  status: number;
  responseMs: number;
  htmlKb: number;
  visibleTextChars: number;
  articleMarkerCount: number;
  articleLayoutMarkerCount: number;
  scriptTagCount: number;
  expectedTextHitCount: number;
  expectedText: string;
  contentInInitialHtml: boolean;
  note: string;
}

interface LoadMetric {
  timestamp: string;
  strategy: StrategySlug;
  page: PageSlug;
  url: string;
  requests: number;
  concurrency: number;
  successCount: number;
  failureCount: number;
  bytesAverageKb: number;
  responseAverageMs: number;
  responseMedianMs: number;
  responseP95Ms: number;
  responseP99Ms: number;
  responseMinMs: number;
  responseMaxMs: number;
}

const rootDir = resolve(new URL("..", import.meta.url).pathname);
const strategies: StrategyConfig[] = [
  { slug: "csr", label: "Client-Side Rendering", port: 4173, baseUrl: "http://127.0.0.1:4173" },
  { slug: "ssr", label: "Server-Side Rendering", port: 4174, baseUrl: "http://127.0.0.1:4174" },
  { slug: "ssg", label: "Static Site Generation", port: 4175, baseUrl: "http://127.0.0.1:4175" }
];

const expectedContentByPage: Record<PageSlug, string> = {
  home: "Portais leves ganham prioridade",
  detail: "Especialistas defendem",
  search: "Resultados para"
};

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

function getNumberArg(args: Map<string, string | boolean>, key: string, fallback: number) {
  const value = getStringArg(args, key);
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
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

function round(value: number) {
  return Number(value.toFixed(2));
}

function toKb(bytes: number) {
  return round(bytes / 1024);
}

function csvEscape(value: unknown) {
  if (value === null || value === undefined) {
    return "";
  }

  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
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

function countMatches(text: string, pattern: RegExp) {
  return [...text.matchAll(pattern)].length;
}

function getPagePath(pageSlug: PageSlug) {
  const page = experimentPages.find((item) => item.slug === pageSlug);
  if (!page) {
    throw new Error(`Unknown page: ${pageSlug}`);
  }

  return page.path;
}

function getUrl(strategy: StrategyConfig, page: PageSlug) {
  return new URL(getPagePath(page), strategy.baseUrl).toString();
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

    await new Promise((resolveSleep) => setTimeout(resolveSleep, 500));
  }

  throw new Error(`Timed out waiting for ${url}: ${String(lastError)}`);
}

async function fetchText(url: string) {
  const startedAt = performance.now();
  const response = await fetch(url, {
    headers: {
      accept: "text/html",
      "cache-control": "no-cache"
    }
  });
  const text = await response.text();

  return {
    status: response.status,
    text,
    responseMs: round(performance.now() - startedAt)
  };
}

async function collectHtmlMetric(strategy: StrategyConfig, page: PageSlug): Promise<HtmlMetric> {
  const url = getUrl(strategy, page);
  const response = await fetchText(url);
  const htmlWithoutScripts = stripScriptsAndStyles(response.text);
  const text = visibleText(htmlWithoutScripts);
  const expectedText = expectedContentByPage[page];
  const expectedTextHitCount = countMatches(text, new RegExp(expectedText, "gi"));
  const articleMarkerCount = countMatches(htmlWithoutScripts, /data-tcc-article\b/g);
  const articleLayoutMarkerCount = countMatches(htmlWithoutScripts, /data-tcc-article-layout\b/g);
  const scriptTagCount = countMatches(response.text, /<script\b/gi);
  const contentInInitialHtml = expectedTextHitCount > 0;

  let note = "HTML inicial contem conteudo util sem depender de execucao de JavaScript.";
  if (!contentInInitialHtml && strategy.slug === "csr") {
    note = "HTML inicial minimo; conteudo depende de JavaScript e fetch da API no navegador.";
  } else if (!contentInInitialHtml && strategy.slug === "ssg" && page === "search") {
    note = "HTML estatico contem a rota base de busca; resultado com query depende de hidratacao no cliente.";
  } else if (!contentInInitialHtml) {
    note = "Conteudo esperado nao apareceu no HTML inicial desta rota.";
  }

  return {
    timestamp: new Date().toISOString(),
    strategy: strategy.slug,
    page,
    url,
    status: response.status,
    responseMs: response.responseMs,
    htmlKb: toKb(Buffer.byteLength(response.text)),
    visibleTextChars: text.length,
    articleMarkerCount,
    articleLayoutMarkerCount,
    scriptTagCount,
    expectedTextHitCount,
    expectedText,
    contentInInitialHtml,
    note
  };
}

function percentile(values: number[], target: number) {
  if (!values.length) {
    return 0;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((target / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, index))] ?? 0;
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

async function collectLoadMetric(params: {
  strategy: StrategyConfig;
  page: PageSlug;
  requests: number;
  concurrency: number;
  warmups: number;
}): Promise<LoadMetric> {
  const baseUrl = getUrl(params.strategy, params.page);

  for (let index = 0; index < params.warmups; index += 1) {
    await fetchText(`${baseUrl}${baseUrl.includes("?") ? "&" : "?"}__warmup=${index}`);
  }

  const durations: number[] = [];
  const byteSizes: number[] = [];
  let successCount = 0;
  let failureCount = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < params.requests) {
      const requestIndex = cursor;
      cursor += 1;
      const url = `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}__load=${requestIndex}-${Date.now()}`;

      try {
        const response = await fetchText(url);
        durations.push(response.responseMs);
        byteSizes.push(Buffer.byteLength(response.text));
        if (response.status >= 200 && response.status < 400) {
          successCount += 1;
        } else {
          failureCount += 1;
        }
      } catch {
        failureCount += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: params.concurrency }, () => worker()));

  return {
    timestamp: new Date().toISOString(),
    strategy: params.strategy.slug,
    page: params.page,
    url: baseUrl,
    requests: params.requests,
    concurrency: params.concurrency,
    successCount,
    failureCount,
    bytesAverageKb: toKb(average(byteSizes)),
    responseAverageMs: round(average(durations)),
    responseMedianMs: round(percentile(durations, 50)),
    responseP95Ms: round(percentile(durations, 95)),
    responseP99Ms: round(percentile(durations, 99)),
    responseMinMs: round(durations.length ? Math.min(...durations) : 0),
    responseMaxMs: round(durations.length ? Math.max(...durations) : 0)
  };
}

function writeHtmlCsv(rows: HtmlMetric[]) {
  const headers = [
    "timestamp",
    "strategy",
    "page",
    "url",
    "status",
    "responseMs",
    "htmlKb",
    "visibleTextChars",
    "articleMarkerCount",
    "articleLayoutMarkerCount",
    "scriptTagCount",
    "expectedTextHitCount",
    "expectedText",
    "contentInInitialHtml",
    "note"
  ];

  return [
    headers,
    ...rows.map((row) => [
      row.timestamp,
      row.strategy,
      row.page,
      row.url,
      row.status,
      row.responseMs,
      row.htmlKb,
      row.visibleTextChars,
      row.articleMarkerCount,
      row.articleLayoutMarkerCount,
      row.scriptTagCount,
      row.expectedTextHitCount,
      row.expectedText,
      row.contentInInitialHtml,
      row.note
    ])
  ]
    .map((row) => row.map(csvEscape).join(","))
    .join("\n") + "\n";
}

function writeLoadCsv(rows: LoadMetric[]) {
  const headers = [
    "timestamp",
    "strategy",
    "page",
    "url",
    "requests",
    "concurrency",
    "successCount",
    "failureCount",
    "bytesAverageKb",
    "responseAverageMs",
    "responseMedianMs",
    "responseP95Ms",
    "responseP99Ms",
    "responseMinMs",
    "responseMaxMs"
  ];

  return [
    headers,
    ...rows.map((row) => [
      row.timestamp,
      row.strategy,
      row.page,
      row.url,
      row.requests,
      row.concurrency,
      row.successCount,
      row.failureCount,
      row.bytesAverageKb,
      row.responseAverageMs,
      row.responseMedianMs,
      row.responseP95Ms,
      row.responseP99Ms,
      row.responseMinMs,
      row.responseMaxMs
    ])
  ]
    .map((row) => row.map(csvEscape).join(","))
    .join("\n") + "\n";
}

function table(headers: string[], rows: Array<Array<string | number | boolean>>) {
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`)
  ].join("\n");
}

function buildReport(params: {
  htmlMetrics: HtmlMetric[];
  loadMetrics: LoadMetric[];
  requests: number;
  concurrency: number;
  outputDir: string;
}) {
  const htmlTable = table(
    ["Estrategia", "Pagina", "Conteudo no HTML", "Texto visivel", "Marcadores artigo", "HTML KB", "Nota"],
    params.htmlMetrics.map((row) => [
      row.strategy.toUpperCase(),
      row.page,
      row.contentInInitialHtml ? "sim" : "nao",
      row.visibleTextChars,
      row.articleMarkerCount,
      row.htmlKb,
      row.note
    ])
  );

  const loadTable = table(
    ["Estrategia", "Pagina", "Req.", "Conc.", "Mediana ms", "P95 ms", "P99 ms", "Falhas", "KB medio"],
    params.loadMetrics.map((row) => [
      row.strategy.toUpperCase(),
      row.page,
      row.requests,
      row.concurrency,
      row.responseMedianMs,
      row.responseP95Ms,
      row.responseP99Ms,
      row.failureCount,
      row.bytesAverageKb
    ])
  );

  return `# Coleta De Vantagens Praticas De Renderizacao

Esta coleta complementa Lighthouse e interacoes. O objetivo e observar vantagens praticas que ajudam a explicar os resultados do TCC:

- CSR: menor trabalho de renderizacao no servidor, mas HTML inicial sem conteudo util.
- SSR: HTML inicial ja contem conteudo e consultas dinamicas, com custo de renderizacao por requisicao.
- SSG: HTML pre-gerado para paginas conhecidas, com baixo custo de resposta; consultas arbitrarias exigem hidratacao, SSR ou pre-geracao especifica.

## Configuracao

- Requisicoes por teste de carga: ${params.requests}
- Concorrencia: ${params.concurrency}
- Saida: \`${params.outputDir}\`

## Conteudo No HTML Inicial

${htmlTable}

## Custo De Resposta HTTP Sob Carga Local

${loadTable}

## Como Interpretar

- \`contentInInitialHtml=false\` em CSR e esperado: a vantagem pratica e simplificar a entrega inicial do servidor, enquanto o custo de montar conteudo passa para o navegador.
- \`contentInInitialHtml=true\` em SSR mostra a vantagem pratica para conteudo, SEO e exibicao sem depender do fetch inicial no navegador.
- \`contentInInitialHtml=true\` em SSG para a busca significa que a rota avaliada foi pre-gerada (\`/buscar/desempenho\`); buscas arbitrarias continuam sendo limitacao de SSG puro e devem ser analisadas separadamente.
- P95/P99 maiores no SSR indicam o custo de renderizar a resposta e consultar dados a cada requisicao. P95/P99 menores em SSG indicam vantagem de servir conteudo pre-gerado.
`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const selectedStrategies =
    getListArg<StrategySlug>(args, "strategies") ?? strategies.map((strategy) => strategy.slug);
  const selectedPages =
    getListArg<PageSlug>(args, "pages") ?? (experimentPages.map((page) => page.slug) as PageSlug[]);
  const requests = getNumberArg(args, "requests", 60);
  const concurrency = getNumberArg(args, "concurrency", 10);
  const warmups = getNumberArg(args, "warmups", 5);
  const apiHealthUrl = getStringArg(args, "api-health-url") ?? "http://127.0.0.1:4180/health";
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outputDir = resolve(rootDir, getStringArg(args, "output") ?? `resultados/${timestamp}-practical-advantages`);

  if (!existsSync(rootDir)) {
    throw new Error(`Invalid root dir: ${rootDir}`);
  }

  const selectedStrategyConfigs = strategies
    .filter((strategy) => selectedStrategies.includes(strategy.slug))
    .map((strategy) => ({
      ...strategy,
      baseUrl: getStrategyBaseUrl(args, strategy)
    }));

  await waitForUrl(apiHealthUrl);
  await Promise.all(selectedStrategyConfigs.map((strategy) => waitForUrl(strategy.baseUrl)));
  await mkdir(outputDir, { recursive: true });

  const manifest = {
    createdAt: new Date().toISOString(),
    strategies: selectedStrategies,
    pages: selectedPages,
    requests,
    concurrency,
    warmups,
    apiHealthUrl,
    baseUrls: Object.fromEntries(selectedStrategyConfigs.map((strategy) => [strategy.slug, strategy.baseUrl])),
    outputDir,
    measurement:
      "Initial HTML content audit and local HTTP load test for practical advantages of CSR, SSR and SSG"
  };

  const htmlMetrics: HtmlMetric[] = [];
  for (const strategy of selectedStrategyConfigs) {
    for (const page of selectedPages) {
      process.stdout.write(`[html] ${strategy.slug}/${page}\n`);
      htmlMetrics.push(await collectHtmlMetric(strategy, page));
      await writeFile(join(outputDir, "html-content.csv"), writeHtmlCsv(htmlMetrics));
    }
  }

  const loadMetrics: LoadMetric[] = [];
  for (const strategy of selectedStrategyConfigs) {
    for (const page of selectedPages) {
      process.stdout.write(`[load] ${strategy.slug}/${page} requests=${requests} concurrency=${concurrency}\n`);
      loadMetrics.push(await collectLoadMetric({ strategy, page, requests, concurrency, warmups }));
      await writeFile(join(outputDir, "server-load.csv"), writeLoadCsv(loadMetrics));
    }
  }

  await writeFile(join(outputDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  await writeFile(join(outputDir, "html-content.csv"), writeHtmlCsv(htmlMetrics));
  await writeFile(join(outputDir, "server-load.csv"), writeLoadCsv(loadMetrics));
  await writeFile(join(outputDir, "summary.json"), `${JSON.stringify({ htmlMetrics, loadMetrics }, null, 2)}\n`);
  await writeFile(join(outputDir, "relatorio.md"), buildReport({ htmlMetrics, loadMetrics, requests, concurrency, outputDir }));

  process.stdout.write(`Done. Practical advantage results written to ${outputDir}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
