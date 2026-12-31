"use client";

import { useMemo, useState } from "react";
import { EntryForm } from "@/components/EntryForm";
import { useLedger } from "@/components/LedgerProvider";
import { bangkokMonth, formatThaiDate, formatThaiMonth, monthOptions } from "@/lib/bangkok";
import { formatBaht, totals } from "@/lib/money";
import type { Entry, EntryType } from "@/lib/types";
import { filterEntries } from "@/lib/validate";

export default function HistoryPage() {
  const { ready, entries, mode, editEntry, removeEntry, importLocal, localImportCount } =
    useLedger();
  const currentMonth = bangkokMonth();
  const [month, setMonth] = useState(currentMonth);
  const [type, setType] = useState<"all" | EntryType>("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Entry | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const months = useMemo(() => monthOptions(entries, currentMonth), [entries, currentMonth]);
  const filtered = useMemo(
    () => filterEntries(entries, { month, type, query }),
    [entries, month, type, query],
  );
  const summary = totals(filtered);

  async function downloadExcel() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          mode === "sheet"
            ? { ids: filtered.map((entry) => entry.id) }
            : { entries: filtered },
        ),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "ดาวน์โหลดไม่สำเร็จ");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `รายรับรายจ่าย-${month === "all" ? "ทั้งหมด" : month}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ดาวน์โหลดไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setMessage(null);
    try {
      await removeEntry(pendingDelete.id);
      setPendingDelete(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    setBusy(true);
    setMessage(null);
    try {
      const imported = await importLocal();
      setMessage(`ส่งรายการในเครื่องไปที่ชีตแล้ว ${imported} รายการ`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "นำเข้าไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-3 gap-2">
        <SummaryCard label="รายรับ" value={formatBaht(summary.income)} tone="income" />
        <SummaryCard label="รายจ่าย" value={formatBaht(summary.expense)} tone="expense" />
        <SummaryCard label="คงเหลือ" value={formatBaht(summary.balance)} tone="balance" />
      </section>

      {mode === "sheet" && localImportCount > 0 ? (
        <button
          type="button"
          onClick={() => void handleImport()}
          disabled={busy}
          className="w-full rounded-2xl bg-[var(--income-soft)] px-4 py-3 text-left text-sm text-[var(--income)]"
        >
          มีรายการในเครื่อง {localImportCount} รายการ กดเพื่อส่งไปที่ Google Sheet
        </button>
      ) : null}

      <section className="space-y-2 rounded-3xl bg-[var(--card)] p-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ค้นหาชื่อรายการ"
          className="h-11 w-full rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 text-base outline-none"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="h-11 rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 text-sm"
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
            className="h-11 rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-3 text-sm"
          >
            <option value="all">ทุกประเภท</option>
            <option value="income">รายรับ</option>
            <option value="expense">รายจ่าย</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => void downloadExcel()}
          disabled={busy || filtered.length === 0}
          className="h-11 w-full rounded-2xl bg-[var(--ink)] text-sm font-medium text-[var(--paper)] disabled:opacity-50"
        >
          ดาวน์โหลด Excel
        </button>
      </section>

      {message ? <p className="text-sm text-[var(--muted)]">{message}</p> : null}

      <ul className="space-y-2">
        {!ready ? (
          <li className="rounded-2xl bg-[var(--card)] px-4 py-6 text-center text-sm text-[var(--muted)]">
            กำลังโหลด...
          </li>
        ) : null}
        {ready && filtered.length === 0 ? (
          <li className="rounded-2xl bg-[var(--card)] px-4 py-6 text-center text-sm text-[var(--muted)]">
            ไม่พบรายการในช่วงนี้
          </li>
        ) : null}
        {filtered.map((entry) => (
          <li key={entry.id} className="rounded-2xl bg-[var(--card)] px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{entry.name}</p>
                <p className="text-xs text-[var(--muted)]">
                  {formatThaiDate(entry.date)}
                  {entry.time ? ` · ${entry.time}` : ""}
                  {" · "}
                  {entry.type === "income" ? "รายรับ" : "รายจ่าย"}
                </p>
              </div>
              <p
                className={`shrink-0 font-semibold ${
                  entry.type === "income" ? "text-[var(--income)]" : "text-[var(--expense)]"
                }`}
              >
                {entry.type === "income" ? "+" : "-"}
                {formatBaht(entry.amount)}
              </p>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setEditing(entry)}
                className="h-10 flex-1 rounded-xl bg-[var(--chip)] text-sm font-medium"
              >
                แก้ไข
              </button>
              <button
                type="button"
                onClick={() => setPendingDelete(entry)}
                className="h-10 flex-1 rounded-xl bg-[var(--expense-soft)] text-sm font-medium text-[var(--expense)]"
              >
                ลบ
              </button>
            </div>
          </li>
        ))}
      </ul>

      {editing ? (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-3 sm:items-center">
          <div className="flex max-h-[min(92dvh,720px)] w-full max-w-md flex-col rounded-3xl bg-[var(--paper)] p-4">
            <h2 className="mb-3 shrink-0 text-lg font-semibold">แก้ไขรายการ</h2>
            <div className="min-h-0 flex-1 overflow-y-auto pb-2">
              <EntryForm
                initial={editing}
                submitLabel="บันทึกการแก้ไข"
                onCancel={() => setEditing(null)}
                onSubmit={async (input) => {
                  await editEntry(editing.id, input);
                  setEditing(null);
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {pendingDelete ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[var(--card)] p-5">
            <h2 className="text-lg font-semibold">ลบรายการนี้?</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {pendingDelete.name} · {formatBaht(pendingDelete.amount)}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="h-11 flex-1 rounded-2xl bg-[var(--chip)] font-medium"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={busy}
                className="h-11 flex-1 rounded-2xl bg-[var(--expense)] font-medium text-white"
              >
                ลบ
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({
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
    <div className="rounded-2xl bg-[var(--card)] px-2 py-3 text-center">
      <p className="text-[11px] text-[var(--muted)]">{label}</p>
      <p className={`mt-1 text-sm font-semibold ${color}`}>{value}</p>
    </div>
  );
}
