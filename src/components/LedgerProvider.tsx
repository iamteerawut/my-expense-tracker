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
  updateLocalEntry,
} from "@/lib/local-store";
import type { Entry, EntryInput, StatusResponse, StorageMode } from "@/lib/types";
import { compareEntriesNewestFirst } from "@/lib/validate";

type LedgerContextValue = {
  ready: boolean;
  mode: StorageMode;
  status: StatusResponse | null;
  entries: Entry[];
  error: string | null;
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

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [localImportCount, setLocalImportCount] = useState(0);

  const applyStatus = useCallback(async () => {
    const statusRes = await fetch("/api/status", { cache: "no-store" });
    if (!statusRes.ok) {
      setError(await readError(statusRes));
      setReady(true);
      return;
    }
    const nextStatus = (await statusRes.json()) as StatusResponse;
    setStatus(nextStatus);
    setError(null);

    if (nextStatus.mode === "sheet") {
      const entriesRes = await fetch("/api/entries", { cache: "no-store" });
      if (!entriesRes.ok) {
        setError(await readError(entriesRes));
        setEntries([]);
        setReady(true);
        return;
      }
      const data = (await entriesRes.json()) as { entries: Entry[] };
      setEntries([...(data.entries ?? [])].sort(compareEntriesNewestFirst));
      setLocalImportCount(localEntriesForImport().length);
    } else {
      setEntries(loadLocalEntries());
      setLocalImportCount(0);
    }
    setReady(true);
  }, []);

  const refresh = useCallback(async () => {
    await applyStatus();
  }, [applyStatus]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await applyStatus();
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [applyStatus]);

  const addEntry = useCallback(
    async (input: EntryInput) => {
      if (status?.mode === "sheet") {
        const response = await fetch("/api/entries", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });
        if (!response.ok) throw new Error(await readError(response));
        await refresh();
        return;
      }
      createLocalEntry(input);
      setEntries(loadLocalEntries());
    },
    [refresh, status?.mode],
  );

  const editEntry = useCallback(
    async (id: string, input: EntryInput) => {
      if (status?.mode === "sheet") {
        const response = await fetch(`/api/entries/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });
        if (!response.ok) throw new Error(await readError(response));
        await refresh();
        return;
      }
      updateLocalEntry(id, input);
      setEntries(loadLocalEntries());
    },
    [refresh, status?.mode],
  );

  const removeEntry = useCallback(
    async (id: string) => {
      if (status?.mode === "sheet") {
        const response = await fetch(`/api/entries/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        if (!response.ok) throw new Error(await readError(response));
        await refresh();
        return;
      }
      deleteLocalEntry(id);
      setEntries(loadLocalEntries());
    },
    [refresh, status?.mode],
  );

  const importLocal = useCallback(async () => {
    const local = localEntriesForImport();
    const response = await fetch("/api/import-local", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: local }),
    });
    if (!response.ok) throw new Error(await readError(response));
    const data = (await response.json()) as { imported: number };
    clearImportedLocalEntries();
    await refresh();
    return data.imported;
  }, [refresh]);

  const value = useMemo<LedgerContextValue>(
    () => ({
      ready,
      mode: status?.mode ?? "local",
      status,
      entries,
      error,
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
