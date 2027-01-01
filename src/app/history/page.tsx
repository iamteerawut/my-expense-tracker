"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Dialog } from "@/components/Dialog";
import { EntryForm } from "@/components/EntryForm";
import { useLedger } from "@/components/LedgerProvider";
import { bangkokMonth, formatThaiDate, formatThaiMonth, monthOptions } from "@/lib/bangkok";
import { formatBaht, totals } from "@/lib/money";
import type { Entry, EntryType } from "@/lib/types";
import { filterEntries } from "@/lib/validate";

export default function HistoryPage() {
  const {
    ready,
    entriesReady,
    switching,
    canRecord,
    entries,
    skipped,
    error,
    loadingEntries,
    ledgers,
    status,
    loadEntries,
    editEntry,
    removeEntry,
  } = useLedger();
  const currentMonth = bangkokMonth();
  const [month, setMonth] = useState(currentMonth);
  const [type, setType] = useState<"all" | EntryType>("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Entry | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loading = !entriesReady || switching;
  const loadFailed = error && !loadingEntries && !switching;
  const placeholder = loadFailed ? "—" : "กำลังโหลด...";

  const months = useMemo(() => monthOptions(entries, currentMonth), [entries, currentMonth]);
  const filtered = useMemo(
    () => filterEntries(entries, { month, type, query }),
    [entries, month, type, query],
  );
  const summary = totals(filtered);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setMessage(null);
    try {
      await removeEntry(pendingDelete.id);
      setPendingDelete(null);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return <p className="text-sm text-[var(--muted)]">กำลังโหลด...</p>;
  }

  if (!canRecord) {
    const missingSheet = Boolean(status?.sheetError) && ledgers.length > 0;
    return (
      <div className="space-y-5">
        <p className="text-sm leading-6 text-[var(--muted)]">
          {missingSheet ? "เลือกชีตอื่นจากหน้าตั้งค่า" : "เพิ่มชีตก่อน จึงจะดูและบันทึกรายการได้"}
        </p>
        <Link
          href={missingSheet ? "/setup" : "/setup/add"}
          className="flex h-12 w-full items-center justify-center bg-[var(--ink)] text-sm font-medium text-[var(--bg)]"
        >
          {missingSheet ? "ไปที่ตั้งค่า" : "เพิ่มชีต"}
        </Link>
      </div>
    );
  }

  const showList = !loading;

  return (
    <div className="space-y-8">
      <section className="grid grid-cols-3 gap-3 border-b border-[var(--line)] pb-4">
        <Summary label="รายรับ" value={loading ? placeholder : formatBaht(summary.income)} tone="income" />
        <Summary label="รายจ่าย" value={loading ? placeholder : formatBaht(summary.expense)} tone="expense" />
        <Summary label="คงเหลือ" value={loading ? placeholder : formatBaht(summary.balance)} tone="balance" />
      </section>

      <section className="border border-[var(--line)] px-4 py-4">
        <h2 className="text-sm font-medium">กรองรายการ</h2>
        <div className="mt-3 space-y-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ค้นหาชื่อรายการ"
            className="h-10 w-full border-b border-[var(--line)] bg-transparent text-base outline-none"
          />
          <div className="grid grid-cols-2 gap-6">
            <select
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className="h-10 border-b border-[var(--line)] bg-transparent text-sm outline-none"
            >
              <option value="all">ทุกเดือน</option>
              {months.map((value) => (
                <option key={value} value={value}>
                  {formatThaiMonth(value)}
                </option>
              ))}
            </select>
            <select
              value={type}
              onChange={(event) => setType(event.target.value as "all" | EntryType)}
              className="h-10 border-b border-[var(--line)] bg-transparent text-sm outline-none"
            >
              <option value="all">ทุกประเภท</option>
              <option value="income">รายรับ</option>
              <option value="expense">รายจ่าย</option>
            </select>
          </div>
        </div>
      </section>

      {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}
      {message ? <p className="text-sm text-[var(--muted)]">{message}</p> : null}
      {skipped.length > 0 ? (
        <p className="text-sm leading-6 text-[var(--expense)]">
          มี {skipped.length} แถวในชีตที่แอปอ่านไม่ได้ เช่น แถว {skipped[0]?.row} ({skipped[0]?.reason})
        </p>
      ) : null}

      <section>
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-sm font-medium">รายการ</h2>
          {showList ? (
            <p className="text-xs text-[var(--muted)]">{filtered.length} รายการ</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void loadEntries()}
          disabled={loadingEntries || switching}
          className="py-2 text-sm underline underline-offset-4 disabled:opacity-50"
        >
          โหลดรายการอีกครั้ง
        </button>
        <ul className="mt-3">
          {loading && !loadFailed ? (
            <li className="py-8 text-sm text-[var(--muted)]">กำลังโหลด...</li>
          ) : null}
          {showList && filtered.length === 0 ? (
            <li className="border-t border-[var(--line)] py-8 text-sm text-[var(--muted)]">
              ไม่พบรายการในช่วงนี้
            </li>
          ) : null}
          {showList
            ? filtered.map((entry) => (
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
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <p className="min-w-0 text-xs text-[var(--muted)]">
                      {formatThaiDate(entry.date)}
                      {entry.time ? ` · ${entry.time}` : ""}
                      {" · "}
                      {entry.type === "income" ? "รายรับ" : "รายจ่าย"}
                    </p>
                    <div className="flex shrink-0 gap-4 text-sm">
                      <button
                        type="button"
                        onClick={() => setEditing(entry)}
                        className="text-[var(--muted)]"
                      >
                        แก้ไข
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(entry)}
                        className="text-[var(--expense)]"
                      >
                        ลบ
                      </button>
                    </div>
                  </div>
                </li>
              ))
            : null}
        </ul>
      </section>

      {editing ? (
        <Dialog labelledBy="edit-entry-title" onClose={() => setEditing(null)} align="end">
          <h2 id="edit-entry-title" className="mb-5 shrink-0 text-lg font-medium">
            แก้ไขรายการ
          </h2>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <EntryForm
              initial={editing}
              submitLabel="บันทึก"
              onCancel={() => setEditing(null)}
              onSubmit={async (input) => {
                await editEntry(editing.id, input);
                setEditing(null);
              }}
            />
          </div>
        </Dialog>
      ) : null}

      {pendingDelete ? (
        <Dialog labelledBy="delete-entry-title" onClose={() => setPendingDelete(null)}>
          <h2 id="delete-entry-title" className="text-lg font-medium">
            ลบรายการนี้?
          </h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {pendingDelete.name} · {formatBaht(pendingDelete.amount)}
          </p>
          <div className="mt-6 flex justify-end gap-5 text-sm">
            <button type="button" onClick={() => setPendingDelete(null)} className="text-[var(--muted)]">
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={() => void confirmDelete()}
              disabled={busy}
              className="text-[var(--expense)]"
            >
              ลบ
            </button>
          </div>
        </Dialog>
      ) : null}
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
