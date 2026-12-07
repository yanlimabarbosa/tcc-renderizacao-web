import { categories, parsePortalLocation } from "@tcc-rendering/core";
import { fetchPortalSnapshot } from "../../api";
import { PortalPage } from "../../PortalPage";

export const dynamic = "force-static";
export const dynamicParams = false;

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return categories.map((category) => ({ slug: category.slug }));
}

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
        code: "SSG",
        label: "Static Site Generation",
        description: "HTML pre-gerado no build para uma categoria conhecida."
      }}
    />
  );
}
