import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SidebarProvider } from "@/components/SidebarContext";
import ClientLayout from "@/components/layout/ClientLayout";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#D6001C",
};

export const metadata: Metadata = {
  title: "Sistem Manajemen Digital Talent Program (DTP)",
  description: "Platform digitalisasi administrasi DTP SMK Telkom Sidoarjo",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "DTP iGracias",
  },
  icons: {
    icon: [
      { url: "/DTP_Monogram.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className="bg-neutral-50 text-neutral-900 font-sans antialiased" suppressHydrationWarning>
        <SidebarProvider>
          <ClientLayout>
            {children}
          </ClientLayout>
        </SidebarProvider>
      </body>
    </html>
  );
}
