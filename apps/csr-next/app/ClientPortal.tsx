"use client";

import { useEffect, useRef, useState } from "react";
import type { PortalSnapshot } from "@tcc-rendering/core";
import { fetchPortalSnapshot } from "./api-client";
import { getSearchHref, parsePortalLocation } from "./routing";
import { PortalLoading, PortalPage, type PortalStrategy } from "./PortalPage";

interface ClientPortalProps {
  strategy: PortalStrategy;
  apiBaseUrl: string;
  initialPathname?: string;
  initialSearch?: string;
  initialSnapshot?: PortalSnapshot | null;
}

function getSnapshotKey(snapshot: Pick<PortalSnapshot, "pathname" | "search">) {
  return `${snapshot.pathname}${snapshot.search}`;
}

export function ClientPortal({
  strategy,
  apiBaseUrl,
  initialPathname = "/",
  initialSearch = "",
  initialSnapshot = null
}: ClientPortalProps) {
  const [route, setRoute] = useState(() => {
    if (typeof window !== "undefined") {
      return parsePortalLocation(window.location.pathname, window.location.search);
    }

    return parsePortalLocation(initialPathname, initialSearch);
  });
  const [snapshot, setSnapshot] = useState<PortalSnapshot | null>(initialSnapshot);
  const [error, setError] = useState<string | null>(null);
  const currentSnapshotKey = useRef(initialSnapshot ? getSnapshotKey(initialSnapshot) : "");

  useEffect(() => {
    const syncFromWindow = () => {
      setRoute(parsePortalLocation(window.location.pathname, window.location.search));
    };

    syncFromWindow();
    window.addEventListener("popstate", syncFromWindow);
    return () => window.removeEventListener("popstate", syncFromWindow);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const routeKey = `${route.pathname}${route.search}`;

    if (snapshot && currentSnapshotKey.current === routeKey) {
      return () => {
        cancelled = true;
      };
    }

    setError(null);
    fetchPortalSnapshot(apiBaseUrl, route)
      .then((nextSnapshot) => {
        if (!cancelled) {
          setSnapshot(nextSnapshot);
          currentSnapshotKey.current = getSnapshotKey(nextSnapshot);
        }
      })
      .catch((fetchError: unknown) => {
        if (!cancelled) {
          setError(fetchError instanceof Error ? fetchError.message : "Falha ao carregar dados");
          setSnapshot(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, route]);

  function navigate(href: string) {
    const target = new URL(href, window.location.origin);
    window.history.pushState({}, "", `${target.pathname}${target.search}`);
    setRoute(parsePortalLocation(target.pathname, target.search));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function search(query: string) {
    navigate(getSearchHref(query));
  }

  if (!snapshot) {
    return <PortalLoading strategy={strategy} error={error} />;
  }

  return <PortalPage {...snapshot} strategy={strategy} onNavigate={navigate} onSearch={search} />;
}
