"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useLedger } from "./LedgerProvider";

const NAV = [
  { href: "/", label: "บันทึก" },
  { href: "/history", label: "ประวัติ" },
  { href: "/setup", label: "ชีต" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { status, mode, ledgers, ledger, setLedger } = useLedger();
  const current = ledgers.find((item) => item.key === ledger);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-[var(--bg)] text-[var(--ink)]">
      <header className="sticky top-0 z-20 bg-[var(--bg)]/95 px-5 pb-4 pt-[max(1.1rem,env(safe-area-inset-top))] backdrop-blur">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-[1.35rem] font-medium tracking-tight">รายรับรายจ่าย</h1>
          <p className="text-xs text-[var(--muted)]">
            {mode === "sheet" ? "ชีต" : "ในเครื่อง"}
          </p>
        </div>
        {ledgers.length > 1 ? (
          <div className="mt-4 flex gap-5 border-b border-[var(--line)]">
            {ledgers.map((item) => {
              const active = item.key === ledger;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLedger(item.key)}
                  className={`-mb-px border-b pb-2 text-sm ${
                    active
                      ? "border-[var(--ink)] text-[var(--ink)]"
                      : "border-transparent text-[var(--muted)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-2 text-sm text-[var(--muted)]">{current?.label ?? "Teerawut"}</p>
        )}
        {status?.sheetError ? (
          <p className="mt-3 text-sm leading-6 text-[var(--expense)]">
            {status.sheetError} ใช้ข้อมูลในเครื่องไปก่อน
          </p>
        ) : null}
      </header>

      <main className="flex-1 px-5 pb-32 pt-2">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-[var(--line)] bg-[var(--bg)]/95 px-5 pb-[max(0.7rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <ul className="grid grid-cols-3">
          {NAV.map((item) => {
            const active = pathname === item.href;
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
