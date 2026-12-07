import { authors, categories, newsArticles } from "./mock-data";
import type {
  Author,
  Category,
  CategoryWithCount,
  ListNewsOptions,
  NewsArticle,
  NewsArticleDetails,
  NewsListItem
} from "./types";

const collator = new Intl.Collator("pt-BR", {
  sensitivity: "base",
  numeric: true
});

function sortByPriorityAndDate(a: NewsArticle, b: NewsArticle) {
  if (a.priority !== b.priority) {
    return b.priority - a.priority;
  }

  return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function getCategoryBySlug(slug: string): Category {
  const category = categories.find((item) => item.slug === slug);

  if (!category) {
    throw new Error(`Category not found: ${slug}`);
  }

  return category;
}

function getAuthorBySlug(slug: string): Author {
  const author = authors.find((item) => item.slug === slug);

  if (!author) {
    throw new Error(`Author not found: ${slug}`);
  }

  return author;
}

function toListItem(article: NewsArticle): NewsListItem {
  return {
    title: article.title,
    slug: article.slug,
    summary: article.summary,
    category: getCategoryBySlug(article.categorySlug),
    author: getAuthorBySlug(article.authorSlug),
    publishedAt: article.publishedAt,
    readingTimeMinutes: article.readingTimeMinutes,
    heroImage: article.heroImage,
    tags: article.tags,
    priority: article.priority
  };
}

function matchesQuery(article: NewsArticle, query: string) {
  const normalizedQuery = normalize(query);
  const searchableText = normalize(
    [
      article.title,
      article.summary,
      article.categorySlug,
      article.authorSlug,
      article.tags.join(" "),
      article.body.join(" ")
    ].join(" ")
  );

  return searchableText.includes(normalizedQuery);
}

export function listNews(options: ListNewsOptions = {}): NewsListItem[] {
  const { categorySlug, query, limit } = options;

  let result = [...newsArticles];

  if (categorySlug) {
    result = result.filter((article) => article.categorySlug === categorySlug);
  }

  if (query && query.trim().length > 0) {
    result = result.filter((article) => matchesQuery(article, query));
  }

  result.sort(sortByPriorityAndDate);

  if (typeof limit === "number" && limit > 0) {
    result = result.slice(0, limit);
  }

  return result.map(toListItem);
}

export function getArticleBySlug(slug: string): NewsArticleDetails | null {
  const article = newsArticles.find((item) => item.slug === slug);

  if (!article) {
    return null;
  }

  return {
    ...toListItem(article),
    body: article.body
  };
}

export function listCategories(): CategoryWithCount[] {
  return categories
    .map((category) => ({
      ...category,
      articleCount: newsArticles.filter((article) => article.categorySlug === category.slug).length
    }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

export function listAuthors(): Author[] {
  return [...authors].sort((a, b) => collator.compare(a.name, b.name));
}

export function getLatestNews(limit = 4): NewsListItem[] {
  return [...newsArticles]
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .slice(0, limit)
    .map(toListItem);
}

export function getFeaturedNews(limit = 5): NewsListItem[] {
  return listNews({ limit });
}
