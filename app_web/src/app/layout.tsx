import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";

import { AppProviders } from "@/components/providers/app-providers";

import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "UAM Connect — Bolsa de Trabajo UAM",
    template: "%s | UAM Connect",
  },
  description:
    "Plataforma institucional de oportunidades laborales de la Universidad Americana (UAM) para estudiantes, egresados y empresas.",
  icons: {
    icon: "/assets/logos/logo.png",
    apple: "/assets/logos/logo.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0099a8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={poppins.variable}>
      <body className="min-h-dvh bg-[#F4F7F8] font-sans text-[#142E38] antialiased selection:bg-[#E7F6F6] selection:text-[#073F4B]">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
