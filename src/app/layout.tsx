import type { Metadata } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FlipRadar — Cada imóvel, uma decisão mais clara", template: "%s | FlipRadar" },
  description:
    "Analise compra, reforma e revenda de imóveis. Compare cenários, estime resultados e encontre seu preço máximo de compra.",
  icons: { icon: "/icon.svg" },
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
