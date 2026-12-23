import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SG Barber | Barbería a domicilio en Medellín",
  description:
    "Corte completo a domicilio por Samuel Gómez Agudelo. Agenda tu hora en Medellín, Bello y zona sur. Corte, barba, cejas, masaje capilar y mascarilla exfoliante.",
  metadataBase: new URL("https://sgbarber.vercel.app"),
  openGraph: {
    title: "SG Barber | Barbería a domicilio",
    description:
      "Corte completo a domicilio en Medellín y alrededores. Agenda tu hora fácil por WhatsApp/web.",
    locale: "es_CO",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
