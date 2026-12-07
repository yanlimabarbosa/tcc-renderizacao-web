import { ClientPortal } from "../../ClientPortal";

export const dynamic = "force-static";

type Params = Promise<{ query: string }>;

export default async function SearchQueryPage({ params }: { params: Params }) {
  const { query } = await params;

  return (
    <ClientPortal
      apiBaseUrl={process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:4180"}
      initialPathname={`/buscar/${query}`}
      strategy={{
        code: "CSR",
        label: "Client-Side Rendering",
        description: "HTML inicial minimo; conteudo carregado pela API no navegador."
      }}
    />
  );
}
