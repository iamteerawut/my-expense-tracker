"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useLedger } from "./LedgerProvider";

const NAV = [
  { href: "/", label: "บันทึก" },
  { href: "/history", label: "ประวัติ" },
  { href: "/setup", label: "ตั้งค่าชีต" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { status, mode } = useLedger();

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-[var(--paper)] text-[var(--ink)]">
      <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--paper)]/95 px-4 pb-3 pt-[max(0.9rem,env(safe-area-inset-top))] backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium tracking-wide text-[var(--muted)]">ของ Teerawut</p>
            <h1 className="text-xl font-semibold">บันทึกรายรับรายจ่าย</h1>
          </div>
          <span
            className={`mt-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
              mode === "sheet"
                ? "bg-[var(--income-soft)] text-[var(--income)]"
                : "bg-[var(--chip)] text-[var(--muted)]"
            }`}
          >
            {mode === "sheet" ? "ชีตเชื่อมแล้ว" : "ข้อมูลในเครื่อง"}
          </span>
        </div>
        {status?.sheetError ? (
          <p className="mt-2 rounded-xl bg-[var(--expense-soft)] px-3 py-2 text-sm text-[var(--expense)]">
            {status.sheetError} ตอนนี้ใช้ข้อมูลในเครื่องไปก่อน
          </p>
        ) : null}
        {status?.preview ? (
          <p className="mt-2 text-xs text-[var(--muted)]">โหมดพรีวิว ใช้ชีตชุดเดียวกับแอปจริง</p>
        ) : null}
      </header>

      <main className="flex-1 px-4 pb-36 pt-4">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-[var(--line)] bg-[var(--card)]/95 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur">
        <ul className="grid grid-cols-3 gap-1">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`flex h-12 items-center justify-center rounded-2xl text-sm font-medium ${
                    active
                      ? "bg-[var(--ink)] text-[var(--paper)]"
                      : "text-[var(--muted)]"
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
