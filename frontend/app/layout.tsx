import type { Metadata, Viewport } from "next";
import { Noto_Sans_Bengali, Plus_Jakarta_Sans } from "next/font/google";
import { Suspense } from "react";
import { Shell } from "@/components/shell";
import "./globals.css";

// Latin letters come from Jakarta; Bangla falls through to a Bangla face drawn for screens.
const latin = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-latin", adjustFontFallback: false });
const body = Noto_Sans_Bengali({ subsets: ["bengali"], variable: "--font-bn", adjustFontFallback: false });

export const metadata: Metadata = {
  title: "Interviewer-Ai",
  description: "কথা বলে গবেষণা, গোছানো তথ্য",
  applicationName: "Interviewer-Ai",
  appleWebApp: { capable: true, title: "Interviewer-Ai", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};
// The app reaches the screen edges on phones with a notch; pages keep their content inside the safe area.
export const viewport: Viewport = { themeColor: "#0b6b5c", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={`${latin.variable} ${body.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col"><Suspense fallback={null}><Shell>{children}</Shell></Suspense></body>
    </html>
  );
}
