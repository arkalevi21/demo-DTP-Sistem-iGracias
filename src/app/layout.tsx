import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SidebarProvider } from "@/components/SidebarContext";
import ClientLayout from "@/components/layout/ClientLayout";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: "Sistem Manajemen Digital Talent Program (DTP)",
  description: "Platform digitalisasi administrasi DTP SMK Telkom Sidoarjo",
  icons: {
    icon: "/DTP_Monogram.svg",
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
