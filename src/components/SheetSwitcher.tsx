"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useLedger } from "./LedgerProvider";

export function SheetSwitcher() {
  const { ledgers, ledger, setLedger, switching } = useLedger();
  const current = ledgers.find((item) => item.key === ledger);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const canSwitch = ledgers.length > 1;

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!current) return null;

  if (!canSwitch) {
    return (
      <Link href="/setup" className="max-w-[45%] truncate text-sm text-[var(--muted)]">
        {current.label}
      </Link>
    );
  }

  return (
    <div ref={rootRef} className="relative max-w-[45%]">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        disabled={switching}
        onClick={() => setOpen((value) => !value)}
        className="flex max-w-full items-center gap-1 text-sm text-[var(--muted)] disabled:opacity-60"
      >
        <span className="truncate">{switching ? "กำลังสลับชีต..." : current.label}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open ? (
        <ul
          id={menuId}
          role="listbox"
          aria-label="เลือกชีต"
          className="absolute right-0 z-30 mt-2 min-w-40 border border-[var(--line)] bg-[var(--bg)] py-1"
        >
          {ledgers.map((item) => {
            const active = item.key === ledger;
            return (
              <li key={item.key} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setLedger(item.key);
                  }}
                  className="flex h-11 w-full items-center justify-between gap-4 px-3 text-left text-sm"
                >
                  <span className="truncate">{item.label}</span>
                  <span className="shrink-0 text-xs text-[var(--muted)]">
                    {active ? "กำลังใช้" : "เลือก"}
                  </span>
                </button>
              </li>
            );
          })}
          <li className="border-t border-[var(--line)]">
            <Link
              href="/setup"
              onClick={() => setOpen(false)}
              className="flex h-11 items-center px-3 text-sm text-[var(--muted)]"
            >
              ตั้งค่าชีต
            </Link>
          </li>
        </ul>
      ) : null}
    </div>
  );
}
