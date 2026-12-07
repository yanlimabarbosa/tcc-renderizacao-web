import { parsePortalLocation } from "@tcc-rendering/core";
import { fetchPortalSnapshot } from "../../api";
import { PortalPage } from "../../PortalPage";

export const dynamic = "force-static";
export const dynamicParams = false;

type Params = Promise<{ query: string }>;

export function generateStaticParams() {
  return [{ query: "desempenho" }];
}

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
        code: "SSG",
        label: "Static Site Generation",
        description: "HTML pre-gerado no build para uma consulta conhecida do experimento."
      }}
    />
  );
}
