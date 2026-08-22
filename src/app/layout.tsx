import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "1milhaodepixels — Compre um pedaço da internet",
  description: "Um mural permanente para projetos, ideias e pessoas que merecem ser descobertos.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
