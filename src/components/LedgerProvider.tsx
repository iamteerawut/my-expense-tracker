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
  addLocalLedger,
  clearImportedLocalEntries,
  createLocalEntry,
  deleteLocalEntry,
  loadLocalEntries,
  localEntriesForImport,
  readActiveLedger,
  readLocalLedgers,
  updateLocalEntry,
  writeActiveLedger,
} from "@/lib/local-store";
import type { Entry, EntryInput, PublicLedger, StatusResponse, StorageMode } from "@/lib/types";
import { compareEntriesNewestFirst } from "@/lib/validate";

type LedgerContextValue = {
  ready: boolean;
  entriesReady: boolean;
  mode: StorageMode;
  status: StatusResponse | null;
  entries: Entry[];
  error: string | null;
  ledger: string;
  ledgers: PublicLedger[];
  setLedger: (key: string) => void;
  loadEntries: () => Promise<void>;
  addEntry: (input: EntryInput) => Promise<void>;
  editEntry: (id: string, input: EntryInput) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
  addSheet: (label: string, sheet: string) => Promise<void>;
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

function mergeLocalLedgers(ledgers: PublicLedger[]): PublicLedger[] {
  const merged = [...ledgers];
  for (const item of readLocalLedgers()) {
    if (!merged.some((ledger) => ledger.key === item.key)) merged.push(item);
  }
  return merged;
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [entriesReady, setEntriesReady] = useState(false);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [localImportCount, setLocalImportCount] = useState(0);
  const [ledger, setLedgerState] = useState("me");
  const [localLedgers, setLocalLedgers] = useState<PublicLedger[]>([]);

  const applyStatus = useCallback(async (ledgerKey: string) => {
    const statusRes = await fetch(withLedger("/api/status", ledgerKey), { cache: "no-store" });
    if (!statusRes.ok) {
      setError(await readError(statusRes));
      setReady(true);
      return;
    }
    const nextStatus = (await statusRes.json()) as StatusResponse;
    const extras = nextStatus.mode === "local" ? readLocalLedgers() : [];
    setLocalLedgers(extras);
    const available = nextStatus.mode === "local" ? mergeLocalLedgers(nextStatus.ledgers ?? []) : nextStatus.ledgers;
    const selected = available?.some((item) => item.key === ledgerKey)
      ? ledgerKey
      : nextStatus.ledger || ledgerKey;
    setLedgerState(selected);
    writeActiveLedger(selected);
    setStatus(nextStatus);
    setError(null);
    setEntriesReady(false);
    setReady(true);
  }, []);

  const loadEntries = useCallback(async () => {
    if (!status) return;
    if (status.mode === "sheet") {
      const entriesRes = await fetch(withLedger("/api/entries", ledger), { cache: "no-store" });
      if (!entriesRes.ok) {
        setError(await readError(entriesRes));
        setEntries([]);
        setEntriesReady(true);
        return;
      }
      const data = (await entriesRes.json()) as { entries: Entry[] };
      setEntries([...(data.entries ?? [])].sort(compareEntriesNewestFirst));
      setLocalImportCount(localEntriesForImport(ledger).length);
    } else {
      setEntries(loadLocalEntries(ledger));
      setLocalImportCount(0);
    }
    setEntriesReady(true);
  }, [ledger, status]);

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
        const data = (await response.json()) as { entry: Entry };
        setEntries((current) => [data.entry, ...current].sort(compareEntriesNewestFirst));
        return;
      }
      const entry = createLocalEntry(ledger, input);
      setEntries((current) => [entry, ...current].sort(compareEntriesNewestFirst));
    },
    [ledger, status?.mode],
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
        const data = (await response.json()) as { entry: Entry };
        setEntries((current) =>
          current.map((entry) => (entry.id === id ? data.entry : entry)).sort(compareEntriesNewestFirst),
        );
        return;
      }
      updateLocalEntry(ledger, id, input);
      setEntries(loadLocalEntries(ledger));
    },
    [ledger, status?.mode],
  );

  const removeEntry = useCallback(
    async (id: string) => {
      if (status?.mode === "sheet") {
        const response = await fetch(withLedger(`/api/entries/${encodeURIComponent(id)}`, ledger), {
          method: "DELETE",
        });
        if (!response.ok) throw new Error(await readError(response));
        setEntries((current) => current.filter((entry) => entry.id !== id));
        return;
      }
      deleteLocalEntry(ledger, id);
      setEntries(loadLocalEntries(ledger));
    },
    [ledger, status?.mode],
  );

  const addSheet = useCallback(
    async (label: string, sheet: string) => {
      if (status?.serviceAccountEmail) {
        const response = await fetch("/api/ledgers", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ label, sheet }),
        });
        if (!response.ok) throw new Error(await readError(response));
        const data = (await response.json()) as { ledger: PublicLedger };
        await applyStatus(data.ledger.key);
        return;
      }
      const created = addLocalLedger(label);
      setLocalLedgers(readLocalLedgers());
      await applyStatus(created.key);
    },
    [applyStatus, status?.serviceAccountEmail],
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
    await loadEntries();
    return data.imported;
  }, [ledger, loadEntries]);

  const ledgers = useMemo(() => {
    const base = status?.ledgers ?? [
      { key: "me", label: "Teerawut" },
      { key: "mom", label: "คุณแม่" },
    ];
    if (status?.serviceAccountEmail || status?.mode === "sheet") return base;
    const merged = [...base];
    for (const item of localLedgers) {
      if (!merged.some((ledgerItem) => ledgerItem.key === item.key)) merged.push(item);
    }
    return merged;
  }, [localLedgers, status]);

  const value = useMemo<LedgerContextValue>(
    () => ({
      ready,
      entriesReady,
      mode: status?.mode ?? "local",
      status,
      entries,
      error,
      ledger,
      ledgers,
      setLedger,
      loadEntries,
      addEntry,
      editEntry,
      removeEntry,
      addSheet,
      importLocal,
      localImportCount,
    }),
    [
      ready,
      entriesReady,
      status,
      entries,
      error,
      ledger,
      ledgers,
      setLedger,
      loadEntries,
      addEntry,
      editEntry,
      removeEntry,
      addSheet,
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
