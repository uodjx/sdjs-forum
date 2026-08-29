import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SessionProvider } from "@/lib/session";
import { Providers } from "./providers";
import { Navbar, MobileTabbar } from "@/components/navbar";

export const metadata: Metadata = {
  title: {
    default: "山东技师学院学生论坛",
    template: "%s · 山东技师学院学生论坛",
  },
  description:
    "山东技师学院学生论坛：年级班级交流、社团活动、失物招领、二手交易、表白墙树洞、学习资料共享，山技学生的网上聚集地。",
  applicationName: "山东技师学院学生论坛",
  openGraph: {
    title: "山东技师学院学生论坛",
    description: "山技学生的网上聚集地：交流、求助、交易、树洞，都在这里。",
    siteName: "山东技师学院学生论坛",
    type: "website",
    locale: "zh_CN",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-dvh flex flex-col antialiased">
        <Providers>
          <SessionProvider>
            <Navbar />
            <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10">
              {children}
            </main>
            <footer className="hidden md:block py-8 text-center text-xs text-text2">
              山东技师学院学生论坛 · 由学生自主运营，遵守社区公约
            </footer>
            <MobileTabbar />
          </SessionProvider>
        </Providers>
      </body>
    </html>
  );
}
