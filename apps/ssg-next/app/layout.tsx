import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Baixa Rede | SSG",
  description: "Portal experimental gerado com Static Site Generation."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
