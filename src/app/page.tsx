"use client";

import Link from "next/link";
import { EntryForm } from "@/components/EntryForm";
import { useLedger } from "@/components/LedgerProvider";

export default function HomePage() {
  const { ready, canRecord, addEntry, error } = useLedger();

  if (!ready) {
    return <p className="text-sm text-[var(--muted)]">กำลังโหลด...</p>;
  }

  if (!canRecord) {
    return (
      <div className="space-y-5">
        <p className="text-sm leading-6 text-[var(--muted)]">เพิ่มชีตก่อน จึงจะบันทึกรายรับรายจ่ายได้</p>
        <Link
          href="/setup/add"
          className="flex h-12 w-full items-center justify-center bg-[var(--ink)] text-sm font-medium text-[var(--bg)]"
        >
          เพิ่มชีต
        </Link>
        {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <EntryForm submitLabel="บันทึก" onSubmit={addEntry} />
      {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}
    </div>
  );
}
