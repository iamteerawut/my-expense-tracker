"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Entry, EntryInput, PublicLedger, SkippedRow, StatusResponse } from "@/lib/types";
import { compareEntriesNewestFirst } from "@/lib/validate";

const ACTIVE_LEDGER_KEY = "teerawut-ledger-active";
const LEGACY_LOCAL_PREFIX = "teerawut-ledger-v3:";
const LEGACY_EXTRA_KEY = "teerawut-ledger-extra";

type LedgerContextValue = {
  ready: boolean;
  entriesReady: boolean;
  switching: boolean;
  canRecord: boolean;
  status: StatusResponse | null;
  entries: Entry[];
  skipped: SkippedRow[];
  error: string | null;
  ledger: string;
  ledgers: PublicLedger[];
  setLedger: (key: string) => void;
  loadEntries: () => Promise<void>;
  refresh: () => Promise<void>;
  addEntry: (input: EntryInput) => Promise<void>;
  editEntry: (id: string, input: EntryInput) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
  addSheet: (label: string, sheet: string, tab?: string) => Promise<void>;
  renameSheet: (key: string, label: string) => Promise<void>;
  unlinkSheet: (key: string) => Promise<void>;
  setSheetTab: (key: string, tab: string) => Promise<void>;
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
  const [switching, setSwitching] = useState(false);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [skipped, setSkipped] = useState<SkippedRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ledger, setLedgerState] = useState("");
  const statusRequest = useRef(0);
  const entriesRequest = useRef(0);
  const ledgerRef = useRef("");

  const applyStatus = useCallback(async (ledgerKey: string) => {
    const request = ++statusRequest.current;
    const statusRes = await fetch(withLedger("/api/status", ledgerKey), { cache: "no-store" });
    if (request !== statusRequest.current) return;
    if (!statusRes.ok) {
      setError(await readError(statusRes));
      setReady(true);
      setSwitching(false);
      return;
    }
    const nextStatus = (await statusRes.json()) as StatusResponse;
    if (request !== statusRequest.current) return;
    const available = nextStatus.ledgers ?? [];
    const requestedMissing =
      Boolean(ledgerKey) &&
      nextStatus.configured &&
      available.length > 0 &&
      !available.some((item) => item.key === ledgerKey);
    const selected = requestedMissing
      ? ledgerKey
      : available.some((item) => item.key === ledgerKey)
        ? ledgerKey
        : nextStatus.ledger || available[0]?.key || "";
    setLedgerState(selected);
    ledgerRef.current = selected;
    if (selected && !requestedMissing) writeActiveLedger(selected);
    setStatus(nextStatus);
    setError(requestedMissing ? nextStatus.sheetError || "ชีตนี้ใช้ไม่ได้แล้ว" : nextStatus.sheetError);
    setReady(true);
    setSwitching(false);
  }, []);

  const canRecord =
    Boolean(status?.configured) &&
    !status?.sheetError &&
    Boolean(ledger) &&
    (status?.ledgers?.some((item) => item.key === ledger) ?? false);

  const loadEntries = useCallback(async () => {
    const request = ++entriesRequest.current;
    if (!canRecord || !ledger) {
      setEntries([]);
      setSkipped([]);
      setEntriesReady(true);
      return;
    }
    const entriesRes = await fetch(withLedger("/api/entries", ledger), { cache: "no-store" });
    if (request !== entriesRequest.current) return;
    if (!entriesRes.ok) {
      setError(await readError(entriesRes));
      setEntriesReady(true);
      return;
    }
    const data = (await entriesRes.json()) as { entries: Entry[]; skipped?: SkippedRow[] };
    if (request !== entriesRequest.current) return;
    setEntries([...(data.entries ?? [])].sort(compareEntriesNewestFirst));
    setSkipped(data.skipped ?? []);
    setError(null);
    setEntriesReady(true);
  }, [canRecord, ledger]);

  const refresh = useCallback(async () => {
    await applyStatus(ledgerRef.current || readActiveLedger());
  }, [applyStatus]);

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

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      void refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refresh]);

  const setLedger = useCallback(
    (key: string) => {
      if (!key || key === ledger) return;
      setSwitching(true);
      setLedgerState(key);
      ledgerRef.current = key;
      writeActiveLedger(key);
      setEntries([]);
      setSkipped([]);
      setEntriesReady(false);
      setError(null);
      void applyStatus(key);
    },
    [applyStatus, ledger],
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
    async (label: string, sheet: string, tab = "") => {
      if (!status?.serviceAccountEmail) {
        throw new Error("เชื่อม Google ก่อน แล้วค่อยเพิ่มชีต");
      }
      const response = await fetch("/api/ledgers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label, sheet, tab }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { ledger: PublicLedger };
      setEntries([]);
      setSkipped([]);
      setEntriesReady(false);
      await applyStatus(data.ledger.key);
    },
    [applyStatus, status?.serviceAccountEmail],
  );

  const renameSheet = useCallback(
    async (key: string, label: string) => {
      const response = await fetch("/api/ledgers", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, label }),
      });
      if (!response.ok) throw new Error(await readError(response));
      await applyStatus(ledgerRef.current);
    },
    [applyStatus],
  );

  const unlinkSheet = useCallback(
    async (key: string) => {
      const response = await fetch(withLedger("/api/ledgers", key), { method: "DELETE" });
      if (!response.ok) throw new Error(await readError(response));
      const remaining = (status?.ledgers ?? []).filter((item) => item.key !== key);
      const nextKey = key === ledgerRef.current ? remaining[0]?.key || "" : ledgerRef.current;
      setEntries([]);
      setSkipped([]);
      setEntriesReady(false);
      await applyStatus(nextKey);
    },
    [applyStatus, status?.ledgers],
  );

  const setSheetTab = useCallback(
    async (key: string, tab: string) => {
      const response = await fetch("/api/ledgers", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, tab }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setEntries([]);
      setSkipped([]);
      setEntriesReady(false);
      await applyStatus(ledgerRef.current);
    },
    [applyStatus],
  );

  const value = useMemo<LedgerContextValue>(
    () => ({
      ready,
      entriesReady,
      switching,
      canRecord,
      status,
      entries,
      skipped,
      error,
      ledger,
      ledgers: status?.ledgers ?? [],
      setLedger,
      loadEntries,
      refresh,
      addEntry,
      editEntry,
      removeEntry,
      addSheet,
      renameSheet,
      unlinkSheet,
      setSheetTab,
    }),
    [
      ready,
      entriesReady,
      switching,
      canRecord,
      status,
      entries,
      skipped,
      error,
      ledger,
      setLedger,
      loadEntries,
      refresh,
      addEntry,
      editEntry,
      removeEntry,
      addSheet,
      renameSheet,
      unlinkSheet,
      setSheetTab,
    ],
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger() {
  const value = useContext(LedgerContext);
  if (!value) throw new Error("useLedger must be used within LedgerProvider");
  return value;
}
