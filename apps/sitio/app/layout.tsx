import type { Metadata } from "next";
import { connection } from "next/server";
import { Geist, Geist_Mono } from "next/font/google";
import { modoSoloAgro } from "@/lib/agro/solo-agro";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Yellow Data · Inteligencia artificial y datos para empresas",
  description:
    "Asistentes con IA, analítica y automatización con datos. Casos reales y demos interactivas.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // AGRO_ONLY: la CSP lleva un nonce por petición (proxy.ts) y Next solo lo aplica en render dinámico.
  // Sin la variable el sitio sigue siendo estático, igual que antes.
  if (modoSoloAgro()) await connection();
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
