import { parsePortalLocation } from "@tcc-rendering/core";
import { fetchPortalSnapshot } from "../../api";
import { PortalPage } from "../../PortalPage";

export const dynamic = "force-dynamic";

type Params = Promise<{ query: string }>;

export default async function SearchQueryPage({ params }: { params: Params }) {
  const { query } = await params;
  const snapshot = await fetchPortalSnapshot(
    process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4180",
    parsePortalLocation(`/buscar/${query}`)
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
