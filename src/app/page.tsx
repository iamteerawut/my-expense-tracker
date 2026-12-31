"use client";

import { EntryForm } from "@/components/EntryForm";
import { useLedger } from "@/components/LedgerProvider";
import { formatBaht } from "@/lib/money";
import { formatThaiDate } from "@/lib/bangkok";

export default function HomePage() {
  const { ready, addEntry, entries, error } = useLedger();
  const recent = entries.slice(0, 5);

  return (
    <div className="space-y-10">
      <section>
        {!ready ? (
          <p className="text-sm text-[var(--muted)]">กำลังโหลด...</p>
        ) : (
          <EntryForm submitLabel="บันทึก" onSubmit={addEntry} />
        )}
        {error ? <p className="mt-3 text-sm text-[var(--expense)]">{error}</p> : null}
      </section>

      <section>
        <h2 className="mb-3 text-xs tracking-wide text-[var(--muted)]">ล่าสุด</h2>
        <ul>
          {recent.map((entry) => (
            <li
              key={entry.id}
              className="flex items-baseline justify-between gap-4 border-t border-[var(--line)] py-3.5"
            >
              <div>
                <p>{entry.name}</p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {formatThaiDate(entry.date)}
                  {entry.time ? ` · ${entry.time}` : ""}
                </p>
              </div>
              <p
                className={`shrink-0 tabular-nums ${
                  entry.type === "income" ? "text-[var(--income)]" : "text-[var(--expense)]"
                }`}
              >
                {entry.type === "income" ? "+" : "−"}
                {formatBaht(entry.amount)}
              </p>
            </li>
          ))}
          {ready && recent.length === 0 ? (
            <li className="border-t border-[var(--line)] py-8 text-sm text-[var(--muted)]">
              ยังไม่มีรายการ
            </li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}
