import { ClientPortal } from "../ClientPortal";

export const dynamic = "force-static";

export default function SearchPage() {
  return (
    <ClientPortal
      apiBaseUrl={process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:4180"}
      initialPathname="/buscar"
      strategy={{
        code: "CSR",
        label: "Client-Side Rendering",
        description: "HTML inicial minimo; conteudo carregado pela API no navegador."
      }}
    />
  );
}
