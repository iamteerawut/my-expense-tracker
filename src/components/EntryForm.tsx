"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { bangkokToday } from "@/lib/bangkok";
import { parseAmount } from "@/lib/money";
import type { Entry, EntryInput, EntryType } from "@/lib/types";

type Props = {
  initial?: Entry;
  submitLabel: string;
  onSubmit: (input: EntryInput) => Promise<void>;
  onCancel?: () => void;
  disabled?: boolean;
};

function ClockIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function EntryForm({ initial, submitLabel, onSubmit, onCancel, disabled = false }: Props) {
  const amountRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initial?.name ?? "");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [type, setType] = useState<EntryType>(initial?.type ?? "expense");
  const [date, setDate] = useState(() => initial?.date ?? bangkokToday());
  const [time, setTime] = useState(initial?.time ?? "");
  const [showTime, setShowTime] = useState(Boolean(initial?.time));
  const [showDate, setShowDate] = useState(Boolean(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) return;
    amountRef.current?.focus();
    const timer = window.setTimeout(() => setSaved(false), 2500);
    return () => window.clearTimeout(timer);
  }, [saved]);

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
    if (busy || disabled) return;
    setBusy(true);
    try {
      await onSubmit({
        name: name.trim(),
        amount: parsedAmount,
        type,
        date: showDate ? date : bangkokToday(),
        time: showTime ? time : "",
      });
      if (!initial) {
        setName("");
        setAmount("");
        setTime("");
        setShowTime(false);
        setShowDate(false);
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
    <form onSubmit={handleSubmit} onChange={() => setSaved(false)} className="space-y-5">
      <div className="inline-flex border border-[var(--line)]" role="group" aria-label="ประเภทรายการ">
        <button
          disabled={busy || disabled}
          type="button"
          aria-pressed={type === "expense"}
          onClick={() => { setSaved(false); setType("expense"); }}
          className={`h-8 px-3 text-xs ${
            type === "expense" ? "bg-[var(--ink)] text-[var(--bg)]" : "text-[var(--muted)]"
          }`}
        >
          รายจ่าย
        </button>
        <button
          disabled={busy || disabled}
          type="button"
          aria-pressed={type === "income"}
          onClick={() => { setSaved(false); setType("income"); }}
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
            disabled={busy || disabled}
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
          disabled={busy || disabled}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="เช่น ข้าวกลางวัน"
          maxLength={120}
          className="h-11 w-full border-b border-[var(--line)] bg-transparent text-base outline-none"
        />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3 text-sm">
        {showDate ? (
          <label className="flex min-w-0 flex-auto basis-40 items-center gap-3">
            <span className="shrink-0 text-[var(--muted)]">วันที่</span>
            <input
              disabled={busy || disabled}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="min-w-0 flex-1 bg-transparent outline-none"
            />
          </label>
        ) : (
          <button disabled={busy || disabled} type="button" onClick={() => { setDate(bangkokToday()); setShowDate(true); }} className="text-left">
            วันนี้
            <span className="text-[var(--muted)]"> · เปลี่ยนวันที่</span>
          </button>
        )}
        {showTime ? (
          <div className="ml-auto inline-flex items-center rounded-full bg-[var(--line)]/35 pl-3 focus-within:ring-2 focus-within:ring-[var(--muted)]">
            <label className="flex items-center gap-2">
              <ClockIcon />
              <input
                autoFocus={!initial?.time}
                aria-label="เวลารายการ"
                disabled={busy || disabled}
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className="h-10 bg-transparent tabular-nums outline-none"
              />
            </label>
            <button
              type="button"
              aria-label="ลบเวลา"
              disabled={busy || disabled}
              onClick={() => {
                setTime("");
                setShowTime(false);
                setSaved(false);
              }}
              className="grid size-10 place-items-center rounded-full hover:bg-[var(--line)]/50"
            >
              <span aria-hidden="true" className="text-xl leading-none">×</span>
            </button>
          </div>
        ) : (
          <button
            disabled={busy || disabled}
            type="button"
            onClick={() => { setSaved(false); setShowTime(true); }}
            className="ml-auto inline-flex h-10 items-center gap-2 rounded-full bg-[var(--line)]/35 px-3 text-[var(--ink)] hover:bg-[var(--line)]/60"
          >
            <ClockIcon />
            เพิ่มเวลา
          </button>
        )}
      </div>

      {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}
      {saved ? <p className="text-sm text-[var(--income)]">บันทึกแล้ว</p> : null}

      <div className="flex items-center gap-4 pt-1">
        {onCancel ? (
          <button disabled={busy || disabled} type="button" onClick={onCancel} className="text-sm text-[var(--muted)]">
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
