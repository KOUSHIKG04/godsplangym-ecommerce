import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Providers } from "../shell/Providers.tsx";
import { AppShell } from "../shell/AppShell.tsx";
import { loadCatalog } from "../features/catalog/index.ts";
import { api } from "../shared/server/api.ts";
import { Bebas_Neue, Montserrat, Rajdhani } from "next/font/google";
import "../styles/global.css";

const display = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});
const body = Montserrat({
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
});
const brand = Rajdhani({
  weight: ["600", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-brand",
});

export const metadata: Metadata = {
  title: "Gods Plan Supplement — Authentic Sports Nutrition",
  description:
    "Gods Plan Supplement — authentic sports nutrition. Mass gainers and whey isolates from GNC, C9 Nutrition and Outlast Labz, delivered across India.",
  icons: { icon: "/favicon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0A",
};

// re-render pages with fresh catalog data at most once a minute
export const revalidate = 60;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const catalog = await loadCatalog(process.env.VERCEL ? api.handle : undefined);
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${brand.variable}`}>
      <body>
        <Providers catalog={catalog}>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
