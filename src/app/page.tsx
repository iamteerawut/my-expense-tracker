"use client";

import { EntryForm } from "@/components/EntryForm";
import { useLedger } from "@/components/LedgerProvider";

export default function HomePage() {
  const { ready, addEntry, error } = useLedger();

  return (
    <div className="space-y-4">
      <EntryForm submitLabel="บันทึก" onSubmit={addEntry} disabled={!ready} />
      {error ? <p className="text-sm text-[var(--expense)]">{error}</p> : null}
    </div>
  );
}
