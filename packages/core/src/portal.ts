import type {
  CategoryWithCount,
  ListNewsOptions,
  NewsArticleDetails,
  NewsListItem
} from "./types";

export type PortalView = "home" | "detail" | "search";

export interface PortalRoute {
  pathname: string;
  search: string;
  view: PortalView;
  articleSlug?: string;
  query?: string;
  categorySlug?: string;
}

export interface PortalSnapshot {
  view: PortalView;
  pathname: string;
  search: string;
  query: string;
  categorySlug: string;
  categories: CategoryWithCount[];
  articles: NewsListItem[];
  featured: NewsListItem[];
  latest: NewsListItem[];
  article: NewsArticleDetails | null;
}

export function getArticleHref(slug: string) {
  return `/noticias/${encodeURIComponent(slug)}`;
}

export function getCategoryHref(slug: string) {
  return `/categoria/${encodeURIComponent(slug)}`;
}

export function getSearchHref(query: string) {
  const trimmedQuery = query.trim();
  return trimmedQuery ? `/buscar/${encodeURIComponent(trimmedQuery)}` : "/buscar";
}

export function parsePortalLocation(pathname: string, search = ""): PortalRoute {
  const normalizedPathname = pathname || "/";
  const normalizedSearch = search.startsWith("?") ? search : search ? `?${search}` : "";
  const params = new URLSearchParams(normalizedSearch);

  if (normalizedPathname.startsWith("/noticias/")) {
    const articleSlug = decodeURIComponent(normalizedPathname.replace("/noticias/", ""));
    return {
      pathname: normalizedPathname,
      search: normalizedSearch,
      view: "detail",
      articleSlug
    };
  }

  if (normalizedPathname.startsWith("/buscar")) {
    const pathQuery =
      normalizedPathname === "/buscar" ? "" : decodeURIComponent(normalizedPathname.replace(/^\/buscar\/?/, "")).trim();
    const query = pathQuery || params.get("q")?.trim() || "";
    return {
      pathname: pathQuery ? `/buscar/${encodeURIComponent(pathQuery)}` : "/buscar",
      search: normalizedSearch,
      view: "search",
      query
    };
  }

  if (normalizedPathname.startsWith("/categoria/")) {
    const categorySlug = decodeURIComponent(normalizedPathname.replace("/categoria/", "")).trim();
    return {
      pathname: categorySlug ? `/categoria/${encodeURIComponent(categorySlug)}` : "/",
      search: normalizedSearch,
      view: "home",
      categorySlug
    };
  }

  const categorySlug = params.get("categoria")?.trim() ?? "";
  return {
    pathname: "/",
    search: normalizedSearch,
    view: "home",
    categorySlug
  };
}

export function getListOptionsForRoute(route: PortalRoute): ListNewsOptions {
  const options: ListNewsOptions = {};

  if (route.view === "home" && route.categorySlug) {
    options.categorySlug = route.categorySlug;
  }

  if (route.view === "search" && route.query) {
    options.query = route.query;
  }

  return options;
}
