import type { Metadata } from "next";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";
import "katex/dist/katex.min.css";

export const metadata: Metadata = {
  title: "Mock Test Portal",
  description: "Private Mock Test Portal",
  // Added to the Home Screen it opens like an app; on iPhone that is what allows device alerts.
  appleWebApp: { capable: true, title: "Mock Tests", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${fontVariables} antialiased h-full`}>
      <body suppressHydrationWarning className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
