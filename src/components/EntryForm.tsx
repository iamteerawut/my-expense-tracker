"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { bangkokToday, formatThaiDate } from "@/lib/bangkok";
import { parseAmount } from "@/lib/money";
import type { Entry, EntryInput, EntryType } from "@/lib/types";

type Props = {
  initial?: Entry;
  submitLabel: string;
  onSubmit: (input: EntryInput) => Promise<void>;
  onCancel?: () => void;
  disabled?: boolean;
};

export function EntryForm({ initial, submitLabel, onSubmit, onCancel, disabled = false }: Props) {
  const today = useMemo(() => bangkokToday(), []);
  const amountRef = useRef<HTMLInputElement>(null);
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
    if (disabled) return;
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
        amountRef.current?.focus();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="inline-flex border border-[var(--line)]" role="group" aria-label="ประเภทรายการ">
        <button
          type="button"
          aria-pressed={type === "expense"}
          onClick={() => setType("expense")}
          className={`h-8 px-3 text-xs ${
            type === "expense" ? "bg-[var(--ink)] text-[var(--bg)]" : "text-[var(--muted)]"
          }`}
        >
          รายจ่าย
        </button>
        <button
          type="button"
          aria-pressed={type === "income"}
          onClick={() => setType("income")}
          className={`h-8 px-3 text-xs ${
            type === "income" ? "bg-[var(--ink)] text-[var(--bg)]" : "text-[var(--muted)]"
          }`}
        >
          รายรับ
        </button>
      </div>

      <label className="block">
        <span className="mb-2 block text-xs tracking-wide text-[var(--muted)]">จำนวนเงิน</span>
        <div className="flex items-end gap-2 border-b border-[var(--line)] pb-2">
          <span className="pb-1 text-2xl text-[var(--muted)]">฿</span>
          <input
            ref={amountRef}
            inputMode="decimal"
            autoComplete="off"
            autoFocus={!initial}
            placeholder="0.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="w-full bg-transparent text-[2.4rem] font-medium leading-none outline-none"
          />
        </div>
      </label>

      <label className="block">
        <span className="mb-2 block text-xs tracking-wide text-[var(--muted)]">ชื่อรายการ</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="เช่น ข้าวกลางวัน"
          maxLength={120}
          className="h-11 w-full border-b border-[var(--line)] bg-transparent text-base outline-none"
        />
      </label>

      <div className="grid grid-cols-2 gap-6">
        <label className="block">
          <span className="mb-2 block text-xs tracking-wide text-[var(--muted)]">วันที่</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="h-11 w-full border-b border-[var(--line)] bg-transparent text-base outline-none"
          />
          {date ? (
            <span className="mt-1 block text-xs text-[var(--muted)]">{formatThaiDate(date)}</span>
          ) : null}
        </label>
        <div>
          <span className="mb-2 block text-xs tracking-wide text-[var(--muted)]">เวลา</span>
          {showTime ? (
            <input
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className="h-11 w-full border-b border-[var(--line)] bg-transparent text-base outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowTime(true)}
              className="h-11 w-full border-b border-[var(--line)] text-left text-sm text-[var(--muted)]"
            >
              ไม่บังคับ
            </button>
          )}
        </div>
      </div>

      {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}
      {saved ? <p className="text-sm text-[var(--income)]">บันทึกแล้ว</p> : null}

      <div className="flex items-center gap-4 pt-1">
        {onCancel ? (
          <button type="button" onClick={onCancel} className="text-sm text-[var(--muted)]">
            ยกเลิก
          </button>
        ) : null}
        <button
          type="submit"
          disabled={busy || disabled}
          className="h-12 flex-1 bg-[var(--ink)] text-sm font-medium text-[var(--bg)] disabled:opacity-50"
        >
          {busy ? "กำลังบันทึก..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
