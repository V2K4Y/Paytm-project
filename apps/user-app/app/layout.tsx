import "./globals.css";
import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { Providers } from "../provider";

const sans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PayTM",
  description: "Wallet for adding money, paying people, and tracking every transfer.",
};

export default function RootLayout({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <html lang="en" className={sans.variable}>
      <body className="min-h-screen bg-canvas font-sans text-ink-950 antialiased">
        <Providers>
          {children}
          <Toaster position="bottom-center" offset={96} closeButton />
        </Providers>
      </body>
    </html>
  );
}
