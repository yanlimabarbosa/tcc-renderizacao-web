import { parsePortalLocation } from "@tcc-rendering/core";
import { fetchPortalSnapshot } from "./api";
import { PortalPage } from "./PortalPage";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function readParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const category = readParam(params.categoria);
  const search = category ? `?categoria=${encodeURIComponent(category)}` : "";
  const snapshot = await fetchPortalSnapshot(
    process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4180",
    parsePortalLocation("/", search)
  );

  return (
    <PortalPage
      {...snapshot}
      strategy={{
        code: "SSR",
        label: "Server-Side Rendering",
        description: "HTML montado no servidor a cada requisicao da pagina."
      }}
    />
  );
}
