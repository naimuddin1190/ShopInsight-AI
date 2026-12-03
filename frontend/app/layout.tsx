import type { Metadata } from "next";
import { Hind_Siliguri } from "next/font/google";
import { Shell } from "@/components/shell";
import "./globals.css";

const hind = Hind_Siliguri({ subsets: ["bengali", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-hind" });

export const metadata: Metadata = { title: "ShopInsight AI", description: "দোকানের কথা, বাজারের তথ্য" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={`${hind.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col"><Shell>{children}</Shell></body>
    </html>
  );
}
