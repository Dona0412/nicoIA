import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

// La fuente se descarga en el build y se sirve desde nuestro propio dominio (CSP font-src 'self').
const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Leé con Nico", template: "%s · Leé con Nico" },
  description: "Un compañero de lectura para chicos de 1º a 3º grado.",
  applicationName: "Leé con Nico",
  appleWebApp: { capable: true, title: "Leé con Nico", statusBarStyle: "default" },
  formatDetection: { telephone: false, email: false, address: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fff8ee",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Leer las cabeceras hace que todas las páginas se rendericen por request,
  // que es lo que necesita la CSP con nonce. Next.js aplica el nonce solo.
  await headers();

  return (
    <html lang="es-AR" className={`${nunito.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
