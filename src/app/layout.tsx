import type { Metadata, Viewport } from "next";
import { fontVariables } from "@/lib/fonts";
import { THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";
import "katex/dist/katex.min.css";

export const metadata: Metadata = {
  title: "Mock Test Portal",
  description: "Private Mock Test Portal",
  // Added to the Home Screen it opens like an app; on iPhone that is what allows device alerts.
  appleWebApp: { capable: true, title: "Mock Tests", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f13" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${fontVariables} antialiased h-full`}>
      <body suppressHydrationWarning className="min-h-full flex flex-col">
        {/* Before anything is painted: light or dark. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
