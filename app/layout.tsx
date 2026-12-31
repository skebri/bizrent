import type { Metadata } from "next";
import { Geist, Montserrat } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
// Brand font of bizrent.rs, used by the whole interface. The offer document keeps its own font.
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "BizRent ponude",
  description: "Asistent za izradu ponuda",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sr" className={`${geistSans.variable} ${montserrat.variable} h-full antialiased`}>
      <body className="h-full font-brand">{children}</body>
    </html>
  );
}
