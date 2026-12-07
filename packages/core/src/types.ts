export type RenderingStrategy = "csr" | "ssr" | "ssg";

export type ExperimentPage = "home" | "detail" | "search";

export type PerformanceMetricKey =
  | "lcp"
  | "inp"
  | "cls"
  | "fcp"
  | "ttfb"
  | "tbt"
  | "bundleSizeKb"
  | "transferredKb";

export interface NetworkProfile {
  slug: "wifi" | "4g" | "4g-lento" | "3g" | "3g-lento";
  label: string;
  downloadMbps: number;
  uploadMbps: number;
  latencyMs: number;
  description: string;
}

export interface Category {
  name: string;
  slug: string;
  description: string;
}

export interface Author {
  name: string;
  slug: string;
  role: string;
  bio: string;
}

export interface NewsImage {
  src: string;
  alt: string;
  width: number;
  height: number;
  theme: "public" | "network" | "education" | "commerce" | "metrics" | "layout";
}

export interface NewsArticle {
  title: string;
  slug: string;
  summary: string;
  body: string[];
  categorySlug: string;
  authorSlug: string;
  publishedAt: string;
  readingTimeMinutes: number;
  heroImage: NewsImage;
  tags: string[];
  priority: number;
}

export interface NewsListItem {
  title: string;
  slug: string;
  summary: string;
  category: Category;
  author: Author;
  publishedAt: string;
  readingTimeMinutes: number;
  heroImage: NewsImage;
  tags: string[];
  priority: number;
}

export interface NewsArticleDetails extends NewsListItem {
  body: string[];
}

export interface ListNewsOptions {
  categorySlug?: string;
  query?: string;
  limit?: number;
}

export interface CategoryWithCount extends Category {
  articleCount: number;
}
