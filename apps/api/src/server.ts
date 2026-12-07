import "dotenv/config";
import { createServer } from "node:http";
import type { ServerResponse } from "node:http";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  experimentMatrix,
  experimentPages,
  getListOptionsForRoute,
  networkProfiles,
  parsePortalLocation,
  performanceMetrics,
  renderingStrategies,
  type Author,
  type Category,
  type CategoryWithCount,
  type NewsArticleDetails,
  type NewsImage,
  type NewsListItem
} from "@tcc-rendering/core";
import { PrismaClient, type Prisma } from "../../../generated/prisma/client";

const port = Number.parseInt(process.env["PORT"] ?? "4180", 10);
const connectionString = process.env["DATABASE_URL"];

if (!connectionString) {
  throw new Error("DATABASE_URL is required for the API server");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const newsInclude = {
  category: true,
  author: true
} as const;

type ArticleWithRelations = Prisma.NewsGetPayload<{
  include: typeof newsInclude;
}>;

interface StatusResponse {
  statusCode: number;
  body: unknown;
}

function isStatusResponse(result: unknown): result is StatusResponse {
  return (
    typeof result === "object" &&
    result !== null &&
    "statusCode" in result &&
    "body" in result &&
    typeof (result as StatusResponse).statusCode === "number"
  );
}

function sendJson(response: ServerResponse, statusCode: number, body: unknown) {
  const payload = JSON.stringify(body);

  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,OPTIONS",
    "access-control-allow-headers": "content-type",
    "cache-control": "public, max-age=30"
  });
  response.end(payload);
}

function sendError(response: ServerResponse, statusCode: number, message: string) {
  sendJson(response, statusCode, { error: message });
}

function parsePositiveInteger(value: string | null): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function toCategory(category: ArticleWithRelations["category"]): Category {
  return {
    name: category.name,
    slug: category.slug,
    description: category.description
  };
}

function toAuthor(author: ArticleWithRelations["author"]): Author {
  return {
    name: author.name,
    slug: author.slug,
    role: author.role,
    bio: author.bio
  };
}

function toHeroImage(article: ArticleWithRelations): NewsImage {
  const theme = article.heroImageTheme as NewsImage["theme"];

  return {
    src: article.heroImageSrc,
    alt: article.heroImageAlt,
    width: article.heroImageWidth,
    height: article.heroImageHeight,
    theme
  };
}

function toListItem(article: ArticleWithRelations): NewsListItem {
  return {
    title: article.title,
    slug: article.slug,
    summary: article.summary,
    category: toCategory(article.category),
    author: toAuthor(article.author),
    publishedAt: article.publishedAt.toISOString(),
    readingTimeMinutes: article.readingTimeMinutes,
    heroImage: toHeroImage(article),
    tags: article.tags,
    priority: article.priority
  };
}

function toDetails(article: ArticleWithRelations): NewsArticleDetails {
  return {
    ...toListItem(article),
    body: article.body.split(/\n{2,}/)
  };
}

async function listCategories(): Promise<CategoryWithCount[]> {
  const categories = await prisma.category.findMany({
    include: {
      _count: {
        select: { news: true }
      }
    },
    orderBy: { name: "asc" }
  });

  return categories.map((category) => ({
    name: category.name,
    slug: category.slug,
    description: category.description,
    articleCount: category._count.news
  }));
}

async function listAuthors(): Promise<Author[]> {
  const authors = await prisma.author.findMany({
    orderBy: { name: "asc" }
  });

  return authors.map((author) => ({
    name: author.name,
    slug: author.slug,
    role: author.role,
    bio: author.bio
  }));
}

function buildWhere(options: { categorySlug?: string; query?: string }): Prisma.NewsWhereInput {
  const where: Prisma.NewsWhereInput = {};

  if (options.categorySlug) {
    where.category = { slug: options.categorySlug };
  }

  if (options.query) {
    where.OR = [
      { title: { contains: options.query, mode: "insensitive" } },
      { summary: { contains: options.query, mode: "insensitive" } },
      { body: { contains: options.query, mode: "insensitive" } },
      { tags: { has: options.query } }
    ];
  }

  return where;
}

async function listNews(options: { categorySlug?: string; query?: string; limit?: number } = {}) {
  const args = {
    where: buildWhere(options),
    include: newsInclude,
    orderBy: [{ priority: "desc" }, { publishedAt: "desc" }]
  } satisfies Prisma.NewsFindManyArgs;

  const articles = options.limit
    ? await prisma.news.findMany({ ...args, take: options.limit })
    : await prisma.news.findMany(args);

  return articles.map(toListItem);
}

async function getLatestNews(limit = 4) {
  const articles = await prisma.news.findMany({
    include: newsInclude,
    orderBy: [{ publishedAt: "desc" }],
    take: limit
  });

  return articles.map(toListItem);
}

async function getArticleBySlug(slug: string) {
  const article = await prisma.news.findUnique({
    where: { slug },
    include: newsInclude
  });

  return article ? toDetails(article) : null;
}

async function buildPortalSnapshot(url: URL) {
  const route = parsePortalLocation(url.searchParams.get("pathname") ?? "/", url.searchParams.get("search") ?? "");
  const options = getListOptionsForRoute(route);
  const featured = await listNews({ limit: 5 });

  return {
    view: route.view,
    pathname: route.pathname,
    search: route.search,
    query: route.query ?? "",
    categorySlug: route.categorySlug ?? "",
    categories: await listCategories(),
    articles: await listNews(options),
    featured,
    latest: await getLatestNews(4),
    article: route.articleSlug ? await getArticleBySlug(route.articleSlug) : null
  };
}

async function handleRequest(requestUrl: URL) {
  const pathname = requestUrl.pathname;

  if (pathname === "/health") {
    await prisma.$queryRaw`SELECT 1`;
    return {
      ok: true,
      service: "tcc-rendering-api",
      database: "postgresql",
      generatedAt: new Date().toISOString()
    };
  }

  if (pathname === "/portal-snapshot") {
    return { data: await buildPortalSnapshot(requestUrl) };
  }

  if (pathname === "/article-slugs") {
    const articles = await prisma.news.findMany({
      select: { slug: true },
      orderBy: [{ priority: "desc" }, { publishedAt: "desc" }]
    });
    return { data: articles.map((article) => article.slug) };
  }

  if (pathname === "/articles") {
    const options: { categorySlug?: string; query?: string; limit?: number } = {};
    const categorySlug = requestUrl.searchParams.get("category");
    const query = requestUrl.searchParams.get("q");
    const limit = parsePositiveInteger(requestUrl.searchParams.get("limit"));

    if (categorySlug) {
      options.categorySlug = categorySlug;
    }

    if (query) {
      options.query = query;
    }

    if (limit) {
      options.limit = limit;
    }

    return {
      data: await listNews(options)
    };
  }

  if (pathname === "/articles/featured") {
    return { data: await listNews({ limit: parsePositiveInteger(requestUrl.searchParams.get("limit")) ?? 5 }) };
  }

  if (pathname === "/articles/latest") {
    return { data: await getLatestNews(parsePositiveInteger(requestUrl.searchParams.get("limit")) ?? 4) };
  }

  if (pathname.startsWith("/articles/")) {
    const slug = decodeURIComponent(pathname.replace("/articles/", ""));
    const article = await getArticleBySlug(slug);

    if (!article) {
      return { statusCode: 404, body: { error: "Article not found" } };
    }

    return { data: article };
  }

  if (pathname === "/categories") {
    return { data: await listCategories() };
  }

  if (pathname === "/authors") {
    return { data: await listAuthors() };
  }

  if (pathname === "/experiment") {
    return {
      strategies: renderingStrategies,
      pages: experimentPages,
      networks: networkProfiles,
      metrics: performanceMetrics,
      matrix: experimentMatrix
    };
  }

  return { statusCode: 404, body: { error: "Not found" } };
}

const server = createServer(async (request, response) => {
  if (request.method === "OPTIONS") {
    sendJson(response, 204, {});
    return;
  }

  if (request.method !== "GET") {
    sendError(response, 405, "Method not allowed");
    return;
  }

  try {
    const requestUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
    const result = await handleRequest(requestUrl);

    if (isStatusResponse(result)) {
      sendJson(response, result.statusCode, result.body);
      return;
    }

    sendJson(response, 200, result);
  } catch (error) {
    console.error(error);
    sendError(response, 500, error instanceof Error ? error.message : "Internal server error");
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`API listening on http://0.0.0.0:${port}`);
});

async function shutdown() {
  await prisma.$disconnect();
  server.close(() => process.exit(0));
}

process.on("SIGTERM", () => {
  void shutdown();
});
process.on("SIGINT", () => {
  void shutdown();
});
