import type { PortalRoute, PortalSnapshot } from "@tcc-rendering/core";

interface ApiEnvelope<T> {
  data: T;
}

function normalizeApiBaseUrl(apiBaseUrl: string) {
  return apiBaseUrl.replace(/\/+$/, "");
}

async function fetchJson<T>(apiBaseUrl: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${normalizeApiBaseUrl(apiBaseUrl)}${path}`, {
    ...init,
    cache: "force-cache",
    headers: {
      accept: "application/json",
      ...init?.headers
    }
  });

  if (!response.ok) {
    throw new Error(`API request failed ${response.status}: ${path}`);
  }

  return (await response.json()) as T;
}

export async function fetchPortalSnapshot(apiBaseUrl: string, route: PortalRoute): Promise<PortalSnapshot> {
  const params = new URLSearchParams({
    pathname: route.pathname,
    search: route.search
  });
  const envelope = await fetchJson<ApiEnvelope<PortalSnapshot>>(apiBaseUrl, `/portal-snapshot?${params.toString()}`);

  return envelope.data;
}

export async function fetchArticleSlugs(apiBaseUrl: string): Promise<string[]> {
  const envelope = await fetchJson<ApiEnvelope<string[]>>(apiBaseUrl, "/article-slugs");
  return envelope.data;
}
