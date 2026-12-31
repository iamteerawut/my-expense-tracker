"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLedger } from "@/components/LedgerProvider";

export default function AddSheetPage() {
  const router = useRouter();
  const { status, addSheet } = useLedger();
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
      setLabel("");
      setSheet("");
      router.push("/setup");
    } catch (err) {
      setError(err instanceof Error ? err.message : "เพิ่มชีตไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/setup" className="text-sm text-[var(--muted)]">
          กลับไปตั้งค่า
        </Link>
        <h2 className="mt-3 text-lg font-medium">เพิ่มชีต</h2>
      </div>

      <ol className="space-y-2 text-sm leading-6 text-[var(--muted)]">
        <li>1. สร้าง Google Sheet ใหม่</li>
        <li>2. แชร์ชีตนั้นให้บัญชีบริการ เป็นผู้แก้ไข</li>
        <li>3. วางลิงก์ชีต แล้วกดเพิ่ม</li>
      </ol>

      {email ? (
        <div className="border-t border-[var(--line)] pt-4">
          <p className="text-xs text-[var(--muted)]">อีเมลที่ต้องแชร์ให้</p>
          <p className="mt-1 break-all text-sm">{email}</p>
          <button
            type="button"
            onClick={() => void copyEmail()}
            className="mt-2 text-sm underline decoration-[var(--line)] underline-offset-4"
          >
            คัดลอกอีเมล
          </button>
        </div>
      ) : (
        <p className="text-sm leading-6 text-[var(--muted)]">
          ยังเชื่อม Google ไม่ได้ จึงเพิ่มชีตและบันทึกรายการยังไม่ได้
        </p>
      )}

      {email ? (
        <form onSubmit={(event) => void handleAdd(event)} className="space-y-4">
          <label className="block">
            <span className="mb-2 block text-xs text-[var(--muted)]">ชื่อ</span>
            <input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              className="h-11 w-full border-b border-[var(--line)] bg-transparent outline-none"
            />
          </label>
          <label className="block">
            <span className="mb-2 block text-xs text-[var(--muted)]">ลิงก์ Google Sheet</span>
            <input
              value={sheet}
              onChange={(event) => setSheet(event.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="h-11 w-full border-b border-[var(--line)] bg-transparent outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="h-12 w-full bg-[var(--ink)] text-sm font-medium text-[var(--bg)] disabled:opacity-50"
          >
            {busy ? "กำลังเพิ่ม..." : "เพิ่มชีต"}
          </button>
        </form>
      ) : null}
      {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}
      {message ? <p className="text-sm text-[var(--income)]">{message}</p> : null}
    </div>
  );
}
