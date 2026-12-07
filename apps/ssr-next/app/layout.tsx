import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Baixa Rede | SSR",
  description: "Portal experimental renderizado com Server-Side Rendering."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
