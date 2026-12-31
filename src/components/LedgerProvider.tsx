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
import type { Entry, EntryInput, PublicLedger, StatusResponse } from "@/lib/types";
import { compareEntriesNewestFirst } from "@/lib/validate";

const ACTIVE_LEDGER_KEY = "teerawut-ledger-active";
const LEGACY_LOCAL_PREFIX = "teerawut-ledger-v3:";
const LEGACY_EXTRA_KEY = "teerawut-ledger-extra";

type LedgerContextValue = {
  ready: boolean;
  entriesReady: boolean;
  canRecord: boolean;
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
};

const LedgerContext = createContext<LedgerContextValue | null>(null);

function readActiveLedger() {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(ACTIVE_LEDGER_KEY) || "";
}

function writeActiveLedger(ledger: string) {
  if (!ledger) return;
  window.localStorage.setItem(ACTIVE_LEDGER_KEY, ledger);
}

function clearLegacyLocalRecords() {
  if (typeof window === "undefined") return;
  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith(LEGACY_LOCAL_PREFIX) || key === LEGACY_EXTRA_KEY) {
      window.localStorage.removeItem(key);
    }
  }
}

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
  const [entriesReady, setEntriesReady] = useState(false);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ledger, setLedgerState] = useState("");

  const applyStatus = useCallback(async (ledgerKey: string) => {
    const statusRes = await fetch(withLedger("/api/status", ledgerKey), { cache: "no-store" });
    if (!statusRes.ok) {
      setError(await readError(statusRes));
      setReady(true);
      return;
    }
    const nextStatus = (await statusRes.json()) as StatusResponse;
    const available = nextStatus.ledgers ?? [];
    const selected = available.some((item) => item.key === ledgerKey)
      ? ledgerKey
      : nextStatus.ledger || available[0]?.key || "";
    setLedgerState(selected);
    if (selected) writeActiveLedger(selected);
    setStatus(nextStatus);
    setError(null);
    setEntriesReady(false);
    setReady(true);
  }, []);

  const canRecord =
    Boolean(status?.configured) &&
    !status?.sheetError &&
    Boolean(ledger) &&
    (status?.ledgers?.length ?? 0) > 0;

  const loadEntries = useCallback(async () => {
    if (!canRecord || !ledger) {
      setEntries([]);
      setEntriesReady(true);
      return;
    }
    const entriesRes = await fetch(withLedger("/api/entries", ledger), { cache: "no-store" });
    if (!entriesRes.ok) {
      setError(await readError(entriesRes));
      setEntries([]);
      setEntriesReady(true);
      return;
    }
    const data = (await entriesRes.json()) as { entries: Entry[] };
    setEntries([...(data.entries ?? [])].sort(compareEntriesNewestFirst));
    setEntriesReady(true);
  }, [canRecord, ledger]);

  useEffect(() => {
    let cancelled = false;
    clearLegacyLocalRecords();
    void (async () => {
      await applyStatus(readActiveLedger());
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
      if (!canRecord) throw new Error("เพิ่มชีตก่อนจึงจะบันทึกได้");
      const response = await fetch(withLedger("/api/entries", ledger), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { entry: Entry };
      setEntries((current) => [data.entry, ...current].sort(compareEntriesNewestFirst));
    },
    [canRecord, ledger],
  );

  const editEntry = useCallback(
    async (id: string, input: EntryInput) => {
      if (!canRecord) throw new Error("เพิ่มชีตก่อนจึงจะบันทึกได้");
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
    },
    [canRecord, ledger],
  );

  const removeEntry = useCallback(
    async (id: string) => {
      if (!canRecord) throw new Error("เพิ่มชีตก่อนจึงจะบันทึกได้");
      const response = await fetch(withLedger(`/api/entries/${encodeURIComponent(id)}`, ledger), {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(await readError(response));
      setEntries((current) => current.filter((entry) => entry.id !== id));
    },
    [canRecord, ledger],
  );

  const addSheet = useCallback(
    async (label: string, sheet: string) => {
      if (!status?.serviceAccountEmail) {
        throw new Error("เชื่อม Google ก่อน แล้วค่อยเพิ่มชีต");
      }
      const response = await fetch("/api/ledgers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label, sheet }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { ledger: PublicLedger };
      await applyStatus(data.ledger.key);
    },
    [applyStatus, status?.serviceAccountEmail],
  );

  const value = useMemo<LedgerContextValue>(
    () => ({
      ready,
      entriesReady,
      canRecord,
      status,
      entries,
      error,
      ledger,
      ledgers: status?.ledgers ?? [],
      setLedger,
      loadEntries,
      addEntry,
      editEntry,
      removeEntry,
      addSheet,
    }),
    [
      ready,
      entriesReady,
      canRecord,
      status,
      entries,
      error,
      ledger,
      setLedger,
      loadEntries,
      addEntry,
      editEntry,
      removeEntry,
      addSheet,
    ],
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger() {
  const value = useContext(LedgerContext);
  if (!value) throw new Error("useLedger must be used within LedgerProvider");
  return value;
}
