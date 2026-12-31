"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  clearImportedLocalEntries,
  createLocalEntry,
  deleteLocalEntry,
  loadLocalEntries,
  localEntriesForImport,
  readActiveLedger,
  updateLocalEntry,
  writeActiveLedger,
} from "@/lib/local-store";
import type { Entry, EntryInput, PublicLedger, StatusResponse, StorageMode } from "@/lib/types";
import { compareEntriesNewestFirst } from "@/lib/validate";

type LedgerContextValue = {
  ready: boolean;
  mode: StorageMode;
  status: StatusResponse | null;
  entries: Entry[];
  error: string | null;
  ledger: string;
  ledgers: PublicLedger[];
  setLedger: (key: string) => void;
  refresh: () => Promise<void>;
  addEntry: (input: EntryInput) => Promise<void>;
  editEntry: (id: string, input: EntryInput) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
  importLocal: () => Promise<number>;
  localImportCount: number;
};

const LedgerContext = createContext<LedgerContextValue | null>(null);

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error || "ทำรายการไม่สำเร็จ";
  } catch {
    return "ทำรายการไม่สำเร็จ";
  }
}

function withLedger(path: string, ledger: string) {
  const url = new URL(path, "http://local");
  url.searchParams.set("ledger", ledger);
  return `${url.pathname}${url.search}`;
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [localImportCount, setLocalImportCount] = useState(0);
  const [ledger, setLedgerState] = useState("me");

  const applyStatus = useCallback(async (ledgerKey: string) => {
    const statusRes = await fetch(withLedger("/api/status", ledgerKey), { cache: "no-store" });
    if (!statusRes.ok) {
      setError(await readError(statusRes));
      setReady(true);
      return;
    }
    const nextStatus = (await statusRes.json()) as StatusResponse;
    const selected = nextStatus.ledgers?.some((item) => item.key === ledgerKey)
      ? ledgerKey
      : nextStatus.ledger || ledgerKey;
    setLedgerState(selected);
    writeActiveLedger(selected);
    setStatus(nextStatus);
    setError(null);

    if (nextStatus.mode === "sheet") {
      const entriesRes = await fetch(withLedger("/api/entries", selected), { cache: "no-store" });
      if (!entriesRes.ok) {
        setError(await readError(entriesRes));
        setEntries([]);
        setReady(true);
        return;
      }
      const data = (await entriesRes.json()) as { entries: Entry[] };
      setEntries([...(data.entries ?? [])].sort(compareEntriesNewestFirst));
      setLocalImportCount(localEntriesForImport(selected).length);
    } else {
      setEntries(loadLocalEntries(selected));
      setLocalImportCount(0);
    }
    setReady(true);
  }, []);

  const refresh = useCallback(async () => {
    await applyStatus(ledger);
  }, [applyStatus, ledger]);

  useEffect(() => {
    let cancelled = false;
    const initial = readActiveLedger();
    void (async () => {
      await applyStatus(initial);
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [applyStatus]);

  const setLedger = useCallback(
    (key: string) => {
      setReady(false);
      void applyStatus(key);
    },
    [applyStatus],
  );

  const addEntry = useCallback(
    async (input: EntryInput) => {
      if (status?.mode === "sheet") {
        const response = await fetch(withLedger("/api/entries", ledger), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });
        if (!response.ok) throw new Error(await readError(response));
        await refresh();
        return;
      }
      createLocalEntry(ledger, input);
      setEntries(loadLocalEntries(ledger));
    },
    [ledger, refresh, status?.mode],
  );

  const editEntry = useCallback(
    async (id: string, input: EntryInput) => {
      if (status?.mode === "sheet") {
        const response = await fetch(withLedger(`/api/entries/${encodeURIComponent(id)}`, ledger), {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });
        if (!response.ok) throw new Error(await readError(response));
        await refresh();
        return;
      }
      updateLocalEntry(ledger, id, input);
      setEntries(loadLocalEntries(ledger));
    },
    [ledger, refresh, status?.mode],
  );

  const removeEntry = useCallback(
    async (id: string) => {
      if (status?.mode === "sheet") {
        const response = await fetch(withLedger(`/api/entries/${encodeURIComponent(id)}`, ledger), {
          method: "DELETE",
        });
        if (!response.ok) throw new Error(await readError(response));
        await refresh();
        return;
      }
      deleteLocalEntry(ledger, id);
      setEntries(loadLocalEntries(ledger));
    },
    [ledger, refresh, status?.mode],
  );

  const importLocal = useCallback(async () => {
    const local = localEntriesForImport(ledger);
    const response = await fetch(withLedger("/api/import-local", ledger), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: local }),
    });
    if (!response.ok) throw new Error(await readError(response));
    const data = (await response.json()) as { imported: number };
    clearImportedLocalEntries(ledger);
    await refresh();
    return data.imported;
  }, [ledger, refresh]);

  const value = useMemo<LedgerContextValue>(
    () => ({
      ready,
      mode: status?.mode ?? "local",
      status,
      entries,
      error,
      ledger,
      ledgers: status?.ledgers ?? [
        { key: "me", label: "Teerawut" },
        { key: "mom", label: "คุณแม่" },
      ],
      setLedger,
      refresh,
      addEntry,
      editEntry,
      removeEntry,
      importLocal,
      localImportCount,
    }),
    [
      ready,
      status,
      entries,
      error,
      ledger,
      setLedger,
      refresh,
      addEntry,
      editEntry,
      removeEntry,
      importLocal,
      localImportCount,
    ],
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger() {
  const value = useContext(LedgerContext);
  if (!value) throw new Error("useLedger must be used within LedgerProvider");
  return value;
}
