"use client";

import { useMemo, useState, type FormEvent } from "react";
import { bangkokToday } from "@/lib/bangkok";
import { parseAmount } from "@/lib/money";
import type { Entry, EntryInput, EntryType } from "@/lib/types";

type Props = {
  initial?: Entry;
  submitLabel: string;
  onSubmit: (input: EntryInput) => Promise<void>;
  onCancel?: () => void;
};

export function EntryForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const today = useMemo(() => bangkokToday(), []);
  const [name, setName] = useState(initial?.name ?? "");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [type, setType] = useState<EntryType>(initial?.type ?? "expense");
  const [date, setDate] = useState(initial?.date ?? today);
  const [time, setTime] = useState(initial?.time ?? "");
  const [showTime, setShowTime] = useState(Boolean(initial?.time));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const parsedAmount = parseAmount(amount);
    if (!name.trim()) {
      setError("กรุณาใส่ชื่อรายการ");
      return;
    }
    if (parsedAmount === null) {
      setError("กรุณาใส่จำนวนเงินให้ถูกต้อง");
      return;
    }
    setBusy(true);
    try {
      await onSubmit({
        name: name.trim(),
        amount: parsedAmount,
        type,
        date,
        time: showTime ? time : "",
      });
      if (!initial) {
        setName("");
        setAmount("");
        setTime("");
        setShowTime(false);
        setDate(bangkokToday());
        setSaved(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setType("expense")}
          className={`h-12 rounded-2xl text-base font-semibold ${
            type === "expense"
              ? "bg-[var(--expense)] text-white"
              : "bg-[var(--chip)] text-[var(--muted)]"
          }`}
        >
          รายจ่าย
        </button>
        <button
          type="button"
          onClick={() => setType("income")}
          className={`h-12 rounded-2xl text-base font-semibold ${
            type === "income"
              ? "bg-[var(--income)] text-white"
              : "bg-[var(--chip)] text-[var(--muted)]"
          }`}
        >
          รายรับ
        </button>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-sm text-[var(--muted)]">จำนวนเงิน</span>
        <div className="flex items-center rounded-2xl border border-[var(--line)] bg-[var(--card)] px-4">
          <span className="text-2xl text-[var(--muted)]">฿</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="h-16 w-full bg-transparent px-2 text-3xl font-semibold outline-none"
          />
        </div>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-sm text-[var(--muted)]">ชื่อรายการ</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="เช่น ข้าวกลางวัน"
          maxLength={120}
          className="h-12 w-full rounded-2xl border border-[var(--line)] bg-[var(--card)] px-4 text-base outline-none"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1.5 block text-sm text-[var(--muted)]">วันที่</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="h-12 w-full rounded-2xl border border-[var(--line)] bg-[var(--card)] px-3 text-base outline-none"
          />
        </label>
        <div>
          <span className="mb-1.5 block text-sm text-[var(--muted)]">เวลา</span>
          {showTime ? (
            <input
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className="h-12 w-full rounded-2xl border border-[var(--line)] bg-[var(--card)] px-3 text-base outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowTime(true)}
              className="h-12 w-full rounded-2xl border border-dashed border-[var(--line)] bg-[var(--card)] text-sm text-[var(--muted)]"
            >
              ใส่เวลา (ไม่บังคับ)
            </button>
          )}
        </div>
      </div>

      {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}
      {saved ? <p className="text-sm text-[var(--income)]">บันทึกแล้ว</p> : null}

      <div className="flex gap-2">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="h-12 flex-1 rounded-2xl bg-[var(--chip)] font-medium"
          >
            ยกเลิก
          </button>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          className="h-12 flex-[2] rounded-2xl bg-[var(--ink)] text-base font-semibold text-[var(--paper)] disabled:opacity-60"
        >
          {busy ? "กำลังบันทึก..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
