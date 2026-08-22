import type { Metadata } from "next";

import "./globals.css";

const siteTitle = "1milhaodepixels — Compre um pedaço da internet";
const siteDescription = "Um mural permanente para projetos, ideias e pessoas que merecem ser descobertos.";

export const metadata: Metadata = {
  metadataBase: new URL("https://1milhaodepixels.dev"),
  title: siteTitle,
  description: siteDescription,
  icons: {
    icon: [{ url: "/favicon.png", type: "image/png" }],
    apple: [{ url: "/favicon.png", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "https://1milhaodepixels.dev",
    siteName: "1milhaodepixels",
    title: siteTitle,
    description: siteDescription,
    images: [{
      url: "/og-graph.png",
      width: 1536,
      height: 1024,
      alt: "1milhaodepixels — um milhão de pixels e mil possibilidades",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: ["/og-graph.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
