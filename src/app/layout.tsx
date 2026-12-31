import type { Metadata, Viewport } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { LedgerProvider } from "@/components/LedgerProvider";
import "./globals.css";

const thai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "บันทึกรายรับรายจ่าย",
  description: "บันทึกรายรับรายจ่ายส่วนตัวของ Teerawut สกุลเงินบาท",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f4efe6",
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
