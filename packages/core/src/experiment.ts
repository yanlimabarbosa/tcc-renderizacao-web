import { networkProfiles, renderingStrategies } from "./mock-data";
import type { ExperimentPage, PerformanceMetricKey, RenderingStrategy } from "./types";

export const experimentPages: Array<{
  slug: ExperimentPage;
  label: string;
  path: string;
  purpose: string;
}> = [
  {
    slug: "home",
    label: "Pagina inicial/listagem",
    path: "/",
    purpose: "Mede carregamento de lista, chamada principal, categorias e cards de noticias."
  },
  {
    slug: "detail",
    label: "Detalhe da noticia",
    path: "/noticias/portais-leves-servicos-essenciais",
    purpose: "Mede carregamento de conteudo textual extenso e imagem principal."
  },
  {
    slug: "search",
    label: "Busca pre-gerada/filtro",
    path: "/buscar/desempenho",
    purpose: "Mede uma consulta textual conhecida, preservando o mesmo dataset e permitindo SSG puro na rota pre-gerada."
  }
];

export const performanceMetrics: Array<{
  key: PerformanceMetricKey;
  label: string;
  category: "core-web-vital" | "complementar";
  unit: "ms" | "score" | "kb";
}> = [
  { key: "lcp", label: "Largest Contentful Paint", category: "core-web-vital", unit: "ms" },
  { key: "inp", label: "Interaction to Next Paint", category: "core-web-vital", unit: "ms" },
  { key: "cls", label: "Cumulative Layout Shift", category: "core-web-vital", unit: "score" },
  { key: "fcp", label: "First Contentful Paint", category: "complementar", unit: "ms" },
  { key: "ttfb", label: "Time to First Byte", category: "complementar", unit: "ms" },
  { key: "tbt", label: "Total Blocking Time", category: "complementar", unit: "ms" },
  { key: "bundleSizeKb", label: "Bundle size", category: "complementar", unit: "kb" },
  { key: "transferredKb", label: "Dados transferidos", category: "complementar", unit: "kb" }
];

export const experimentMatrix = renderingStrategies.flatMap((strategy) =>
  experimentPages.flatMap((page) =>
    networkProfiles.map((network) => ({
      strategy: strategy.slug as RenderingStrategy,
      page: page.slug,
      network: network.slug,
      runs: 5,
      warmupRuns: 1
    }))
  )
);
