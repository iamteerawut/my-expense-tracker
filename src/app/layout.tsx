import type { Metadata, Viewport } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { LedgerProvider } from "@/components/LedgerProvider";
import "./globals.css";

const thai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "บันทึกรายรับรายจ่าย",
  description: "บันทึกรายรับรายจ่ายส่วนตัว สกุลเงินบาท",
  applicationName: "รายรับรายจ่าย",
  appleWebApp: {
    capable: true,
    title: "รายรับรายจ่าย",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f6f5f2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${thai.className} h-full antialiased`}>
      <body className="min-h-full">
        <LedgerProvider>
          <AppShell>
            <Suspense fallback={<p className="text-sm text-[var(--muted)]">กำลังโหลด...</p>}>
              {children}
            </Suspense>
          </AppShell>
        </LedgerProvider>
      </body>
    </html>
  );
}
