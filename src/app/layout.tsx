import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IDI-IT | Sistema de Gestión de Tecnología",
  description:
    "Control integral de inventario TI, redes, servidores, periféricos, telefonía IP, mantenimientos, tickets y reportes gerenciales.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
