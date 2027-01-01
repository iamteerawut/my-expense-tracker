"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { EntryForm } from "@/components/EntryForm";
import { useLedger } from "@/components/LedgerProvider";
import { bangkokToday, formatThaiDate } from "@/lib/bangkok";
import { formatBaht, totals } from "@/lib/money";

export default function HomePage() {
  const {
    ready,
    entriesReady,
    canRecord,
    switching,
    addEntry,
    error,
    entries,
    skipped,
    ledger,
    loadEntries,
    ledgers,
    status,
  } = useLedger();
  const today = bangkokToday();
  const todayEntries = useMemo(
    () => entries.filter((entry) => entry.date === today),
    [entries, today],
  );
  const summary = totals(todayEntries);

  useEffect(() => {
    if (!ready || switching) return;
    void loadEntries();
  }, [ready, switching, ledger, loadEntries, status]);

  if (!ready) {
    return <p className="text-sm text-[var(--muted)]">กำลังโหลด...</p>;
  }

  if (!canRecord) {
    const missingSheet = Boolean(status?.sheetError) && ledgers.length > 0;
    return (
      <div className="space-y-5">
        <p className="text-sm leading-6 text-[var(--muted)]">
          {missingSheet
            ? "เลือกชีตอื่นจากหน้าตั้งค่า"
            : "เพิ่มชีตก่อน จึงจะบันทึกรายรับรายจ่ายได้"}
        </p>
        {missingSheet ? (
          <Link
            href="/setup"
            className="flex h-12 w-full items-center justify-center bg-[var(--ink)] text-sm font-medium text-[var(--bg)]"
          >
            ไปที่ตั้งค่า
          </Link>
        ) : (
          <Link
            href="/setup/add"
            className="flex h-12 w-full items-center justify-center bg-[var(--ink)] text-sm font-medium text-[var(--bg)]"
          >
            เพิ่มชีต
          </Link>
        )}
        {error && error !== status?.sheetError ? (
          <p className="text-sm text-[var(--expense)]">{error}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <EntryForm submitLabel="บันทึก" onSubmit={addEntry} disabled={switching} />
      {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}

      <section className="grid grid-cols-3 gap-3 border-b border-[var(--line)] pb-4">
        <Summary label="รายรับวันนี้" value={formatBaht(summary.income)} tone="income" />
        <Summary label="รายจ่ายวันนี้" value={formatBaht(summary.expense)} tone="expense" />
        <Summary label="คงเหลือวันนี้" value={formatBaht(summary.balance)} tone="balance" />
      </section>

      {skipped.length > 0 ? (
        <p className="text-sm leading-6 text-[var(--expense)]">
          มี {skipped.length} แถวในชีตที่แอปอ่านไม่ได้ เช่น แถว {skipped[0]?.row} ({skipped[0]?.reason})
        </p>
      ) : null}

      <section>
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-sm font-medium">วันนี้</h2>
          {entriesReady && !switching ? (
            <p className="text-xs text-[var(--muted)]">{todayEntries.length} รายการ</p>
          ) : null}
        </div>
        <ul className="mt-3">
          {!entriesReady || switching ? (
            <li className="py-6 text-sm text-[var(--muted)]">กำลังโหลด...</li>
          ) : null}
          {entriesReady && !switching && todayEntries.length === 0 ? (
            <li className="border-t border-[var(--line)] py-6 text-sm text-[var(--muted)]">
              ยังไม่มีรายการวันนี้
            </li>
          ) : null}
          {entriesReady && !switching
            ? todayEntries.map((entry) => (
                <li key={entry.id} className="border-t border-[var(--line)] py-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="min-w-0">{entry.name}</p>
                    <p
                      className={`shrink-0 tabular-nums ${
                        entry.type === "income" ? "text-[var(--income)]" : "text-[var(--expense)]"
                      }`}
                    >
                      {entry.type === "income" ? "+" : "−"}
                      {formatBaht(entry.amount)}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {formatThaiDate(entry.date)}
                    {entry.time ? ` · ${entry.time}` : ""}
                    {" · "}
                    {entry.type === "income" ? "รายรับ" : "รายจ่าย"}
                  </p>
                </li>
              ))
            : null}
        </ul>
      </section>
    </div>
  );
}

function Summary({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "income" | "expense" | "balance";
}) {
  const color =
    tone === "income"
      ? "text-[var(--income)]"
      : tone === "expense"
        ? "text-[var(--expense)]"
        : "text-[var(--ink)]";
  return (
    <div>
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className={`mt-1 text-sm tabular-nums ${color}`}>{value}</p>
    </div>
  );
}
