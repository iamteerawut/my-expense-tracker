"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useLedger } from "./LedgerProvider";
import { SheetSwitcher } from "./SheetSwitcher";

const NAV = [
  { href: "/", label: "บันทึก" },
  { href: "/history", label: "ประวัติ" },
  { href: "/setup", label: "ตั้งค่า" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { status, refresh } = useLedger();
  const hideCurrentSheet = pathname === "/setup" || pathname.startsWith("/setup/");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-[var(--bg)] text-[var(--ink)]">
      <header className="sticky top-0 z-20 bg-[var(--bg)]/95 px-5 pb-4 pt-[max(1.1rem,env(safe-area-inset-top))] backdrop-blur">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-[1.35rem] font-medium tracking-tight">รายรับรายจ่าย</h1>
          {hideCurrentSheet ? null : <SheetSwitcher />}
        </div>
        {status?.sheetError ? (
          <div className="mt-3 space-y-2">
            <p className="text-sm leading-6 text-[var(--expense)]">{status.sheetError}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="text-sm text-[var(--ink)] underline decoration-[var(--line)] underline-offset-4"
            >
              ตรวจการเชื่อมต่ออีกครั้ง
            </button>
          </div>
        ) : null}
      </header>

      <main className="flex-1 px-5 pb-32 pt-2">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-[var(--line)] bg-[var(--bg)]/95 px-5 pb-[max(0.7rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <ul className="grid grid-cols-3">
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-10 items-center justify-center text-sm ${
                    active ? "text-[var(--ink)]" : "text-[var(--muted)]"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
