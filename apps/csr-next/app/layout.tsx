import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Baixa Rede | CSR",
  description: "Portal experimental renderizado no cliente com Client-Side Rendering."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
