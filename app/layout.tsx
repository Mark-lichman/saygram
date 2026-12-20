import type { Metadata } from "next";
import "@cloudscape-design/global-styles/index.css";
import { themeInitScript } from "@/lib/theme-pref";
import "./globals.css";

const isProd = process.env.NODE_ENV === "production";
const basePath = isProd ? "/saygram" : "";

const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL ??
  (isProd ? "https://divinoborges.github.io" : "http://localhost:3000");

const metadataBase = new URL(
  siteUrl.startsWith("http") ? siteUrl : `https://${siteUrl}`,
);

const asset = (path: string) => `${basePath}${path}`;

export const metadata: Metadata = {
  metadataBase,
  title: "Saygram",
  description: "Build Mermaid and draw.io diagrams by voice with AWS architecture guidance.",
  icons: {
    icon: [
      { url: asset("/favicon.ico"), sizes: "any" },
      { url: asset("/favicon-16x16.png"), type: "image/png", sizes: "16x16" },
      { url: asset("/favicon-32x32.png"), type: "image/png", sizes: "32x32" },
      { url: asset("/android-chrome-192x192.png"), type: "image/png", sizes: "192x192" },
      { url: asset("/android-chrome-512x512.png"), type: "image/png", sizes: "512x512" },
    ],
    shortcut: asset("/favicon.ico"),
    apple: [
      { url: asset("/apple-touch-icon.png"), sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: asset("/site.webmanifest"),
  openGraph: {
    title: "Saygram",
    description: "Build Mermaid and draw.io diagrams by voice with AWS architecture guidance.",
    images: [asset("/screenshot.png")],
  },
  twitter: {
    card: "summary_large_image",
    title: "Saygram",
    description: "Build Mermaid and draw.io diagrams by voice with AWS architecture guidance.",
    images: [asset("/screenshot.png")],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
