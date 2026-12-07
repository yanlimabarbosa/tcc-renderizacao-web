import { parsePortalLocation } from "@tcc-rendering/core";
import { fetchArticleSlugs, fetchPortalSnapshot } from "../../api";
import { PortalPage } from "../../PortalPage";

export const dynamic = "force-static";
export const dynamicParams = false;

type Params = Promise<{ slug: string }>;

export async function generateStaticParams() {
  const slugs = await fetchArticleSlugs(process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4180");
  return slugs.map((slug) => ({ slug }));
}

export default async function ArticlePage({ params }: { params: Params }) {
  const { slug } = await params;
  const route = parsePortalLocation(`/noticias/${slug}`);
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
