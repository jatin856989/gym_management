import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import type { ReactNode } from "react";
import { PwaUpdate } from "./pwa";
import "./globals.css";
const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-barlow" });
const head = Barlow_Condensed({ subsets: ["latin"], weight: ["700"], variable: "--font-condensed" });
export const metadata: Metadata = { title: "Gym Manager", description: "Training, food and membership in one place", appleWebApp: { capable: true, title: "Gym", statusBarStyle: "black" }, icons: { apple: "/icon-192.png" } };
export const viewport: Viewport = { themeColor: "#131416", width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en-IN" className={`${body.variable} ${head.variable}`}><body>{children}<PwaUpdate /></body></html>;
}
