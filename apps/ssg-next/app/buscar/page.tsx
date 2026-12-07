import { parsePortalLocation } from "@tcc-rendering/core";
import { fetchPortalSnapshot } from "../api";
import { PortalPage } from "../PortalPage";

export const dynamic = "force-static";

export default async function SearchPage() {
  const route = parsePortalLocation("/buscar");
  const snapshot = await fetchPortalSnapshot(process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4180", route);

  return (
    <PortalPage
      {...snapshot}
      strategy={{
        code: "SSG",
        label: "Static Site Generation",
        description: "HTML pre-gerado no build e entregue como conteudo estatico."
      }}
    />
  );
}
