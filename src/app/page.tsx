"use client";

import Link from "next/link";
import { EntryForm } from "@/components/EntryForm";
import { useLedger } from "@/components/LedgerProvider";

export default function HomePage() {
  const { ready, addEntry, error } = useLedger();

  return (
    <div className="space-y-6">
      {!ready ? (
        <p className="text-sm text-[var(--muted)]">กำลังโหลด...</p>
      ) : (
        <EntryForm submitLabel="บันทึก" onSubmit={addEntry} />
      )}
      {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}
      <p className="text-sm text-[var(--muted)]">
        รายการที่บันทึกแล้วอยู่ในแท็บ{" "}
        <Link href="/history" className="text-[var(--ink)] underline decoration-[var(--line)] underline-offset-4">
          ประวัติ
        </Link>
      </p>
    </div>
  );
}
