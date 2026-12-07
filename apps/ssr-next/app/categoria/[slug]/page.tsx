import { parsePortalLocation } from "@tcc-rendering/core";
import { fetchPortalSnapshot } from "../../api";
import { PortalPage } from "../../PortalPage";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export default async function CategoryPage({ params }: { params: Params }) {
  const { slug } = await params;
  const snapshot = await fetchPortalSnapshot(
    process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4180",
    parsePortalLocation(`/categoria/${slug}`)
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
