import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

// Fuente institucional: Poppins con los pesos necesarios para el panel
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap", // Evita FOIT y mejora el CLS
});

export const metadata: Metadata = {
  title: "Panel de Administración — UAM",
  description: "Panel de Administración Académica · Universidad Americana",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${poppins.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <Toaster position="top-right" closeButton richColors />
      </body>
    </html>
  );
}
