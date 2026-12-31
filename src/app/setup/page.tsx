"use client";

import { useState, type FormEvent } from "react";
import { useLedger } from "@/components/LedgerProvider";

export default function SetupPage() {
  const { status, mode, ledgers, ledger, setLedger, addSheet } = useLedger();
  const [label, setLabel] = useState("");
  const [sheet, setSheet] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const email = status?.serviceAccountEmail;

  async function copyEmail() {
    if (!email) return;
    await navigator.clipboard.writeText(email);
    setMessage("คัดลอกอีเมลแล้ว");
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await addSheet(label, sheet);
      setSheet("");
      setMessage("เพิ่มชีตแล้ว");
    } catch (err) {
      setError(err instanceof Error ? err.message : "เพิ่มชีตไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-medium">ชีตที่ใช้</h2>
        {ledgers.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">ยังไม่มีชีต เพิ่มไฟล์แรกจากด้านล่าง</p>
        ) : null}
        <ul className="mt-4">
          {ledgers.map((item) => {
            const active = item.key === ledger;
            return (
              <li key={item.key} className="border-t border-[var(--line)]">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLedger(item.key)}
                  className="flex h-12 w-full items-center justify-between text-left text-sm"
                >
                  <span>{item.label}</span>
                  <span className="text-xs text-[var(--muted)]">{active ? "กำลังใช้" : "เลือก"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-medium">เพิ่มชีต</h2>
        <ol className="mt-3 space-y-2 text-sm leading-6 text-[var(--muted)]">
          <li>1. สร้าง Google Sheet ใหม่</li>
          <li>2. แชร์ชีตนั้นให้บัญชีบริการ เป็นผู้แก้ไข</li>
          <li>3. วางลิงก์ชีต แล้วกดเพิ่ม</li>
        </ol>
        {email ? (
          <div className="mt-4 border-t border-[var(--line)] pt-4">
            <p className="text-xs text-[var(--muted)]">อีเมลที่ต้องแชร์ให้</p>
            <p className="mt-1 break-all text-sm">{email}</p>
            <button type="button" onClick={() => void copyEmail()} className="mt-2 text-sm underline decoration-[var(--line)] underline-offset-4">
              คัดลอกอีเมล
            </button>
          </div>
        ) : (
          <p className="mt-4 text-sm leading-6 text-[var(--muted)]">
            ตอนนี้ยังใช้ข้อมูลในเครื่อง เพิ่มชื่อชีตไว้ก่อนได้ เมื่อเชื่อม Google แล้ว ให้วางลิงก์ชีตจริง
          </p>
        )}

        <form onSubmit={(event) => void handleAdd(event)} className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-2 block text-xs text-[var(--muted)]">ชื่อ</span>
            <input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              className="h-11 w-full border-b border-[var(--line)] bg-transparent outline-none"
            />
          </label>
          {email ? (
            <label className="block">
              <span className="mb-2 block text-xs text-[var(--muted)]">ลิงก์ Google Sheet</span>
              <input
                value={sheet}
                onChange={(event) => setSheet(event.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="h-11 w-full border-b border-[var(--line)] bg-transparent outline-none"
              />
            </label>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="h-12 w-full bg-[var(--ink)] text-sm font-medium text-[var(--bg)] disabled:opacity-50"
          >
            {busy ? "กำลังเพิ่ม..." : "เพิ่มชีต"}
          </button>
        </form>
        {error ? <p className="mt-3 text-sm text-[var(--expense)]">{error}</p> : null}
        {message ? <p className="mt-3 text-sm text-[var(--income)]">{message}</p> : null}
      </section>

      <section className="border-t border-[var(--line)] pt-4 text-sm leading-7 text-[var(--muted)]">
        <p>สถานะ: {mode === "sheet" ? "บันทึกลงชีตแล้ว" : "ยังใช้ข้อมูลในเครื่อง"}</p>
        {status?.missing?.length ? <p className="mt-2">ยังขาดค่า: {status.missing.join(", ")}</p> : null}
        {status?.sheetError ? <p className="mt-2 text-[var(--expense)]">{status.sheetError}</p> : null}
        <p className="mt-3">บนเซิร์ฟเวอร์ใส่แค่ GOOGLE_SERVICE_ACCOUNT_JSON แล้วเพิ่มชีตจากหน้านี้ รายชื่อชีตจะถูกเก็บในแท็บซ่อนของไฟล์ที่แชร์</p>
      </section>
    </div>
  );
}
