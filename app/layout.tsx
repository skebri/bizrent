import type { Metadata } from "next";
import { Geist, Montserrat } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
// Brand font of bizrent.rs. Screens opt in with `font-brand` as they are restyled.
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "BizRent ponude",
  description: "Asistent za izradu ponuda",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sr" className={`${geistSans.variable} ${montserrat.variable} h-full antialiased`}>
      <body className="h-full font-sans">{children}</body>
    </html>
  );
}
