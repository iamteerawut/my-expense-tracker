"use client";

import { EntryForm } from "@/components/EntryForm";
import { useLedger } from "@/components/LedgerProvider";
import { formatBaht } from "@/lib/money";
import { formatThaiDate } from "@/lib/bangkok";

export default function HomePage() {
  const { ready, addEntry, entries, error } = useLedger();
  const recent = entries.slice(0, 5);

  return (
    <div className="space-y-5">
      <section className="rounded-3xl bg-[var(--card)] p-4 shadow-[0_8px_30px_rgba(40,32,20,0.06)]">
        <h2 className="mb-4 text-lg font-semibold">เพิ่มรายการ</h2>
        {!ready ? (
          <p className="text-sm text-[var(--muted)]">กำลังโหลด...</p>
        ) : (
          <EntryForm submitLabel="บันทึก" onSubmit={addEntry} />
        )}
        {error ? <p className="mt-3 text-sm text-[var(--expense)]">{error}</p> : null}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-[var(--muted)]">รายการล่าสุด</h2>
        <ul className="space-y-2">
          {recent.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center justify-between rounded-2xl bg-[var(--card)] px-4 py-3"
            >
              <div>
                <p className="font-medium">{entry.name}</p>
                <p className="text-xs text-[var(--muted)]">
                  {formatThaiDate(entry.date)}
                  {entry.time ? ` · ${entry.time}` : ""}
                </p>
              </div>
              <p
                className={`font-semibold ${
                  entry.type === "income" ? "text-[var(--income)]" : "text-[var(--expense)]"
                }`}
              >
                {entry.type === "income" ? "+" : "-"}
                {formatBaht(entry.amount)}
              </p>
            </li>
          ))}
          {ready && recent.length === 0 ? (
            <li className="rounded-2xl bg-[var(--card)] px-4 py-6 text-center text-sm text-[var(--muted)]">
              ยังไม่มีรายการ
            </li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}
