import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Procurement Control Center", template: "%s · Procurement Control Center" },
  description: "Plataforma de compras corporativas indirectas – Grupo Consenso",
  robots: { index: false, follow: false },
  applicationName: "Compras",
  appleWebApp: { capable: true, title: "Compras", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#1d4ed8",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
