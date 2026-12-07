import { ClientPortal } from "../../ClientPortal";

export const dynamic = "force-static";

type Params = Promise<{ slug: string }>;

export default async function CategoryPage({ params }: { params: Params }) {
  const { slug } = await params;

  return (
    <ClientPortal
      apiBaseUrl={process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:4180"}
      initialPathname={`/categoria/${slug}`}
      strategy={{
        code: "CSR",
        label: "Client-Side Rendering",
        description: "HTML inicial minimo; conteudo carregado pela API no navegador."
      }}
    />
  );
}
