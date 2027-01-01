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
  loadingEntries: boolean;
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

  const [loadingEntries, setLoadingEntries] = useState(false);
  const loadingKey = useRef("");
  const checkingStatus = useRef(false);

  const resetEntries = useCallback(() => {
    ++entriesRequest.current;
    loadingKey.current = "";
    setLoadingEntries(false);
    setEntries([]);
    setSkipped([]);
    setEntriesReady(false);
  }, []);

  const fetchEntries = useCallback(async (key: string) => {
    if (!key || key !== ledgerRef.current || loadingKey.current === key) return;
    const request = ++entriesRequest.current;
    loadingKey.current = key;
    setLoadingEntries(true);
    try {
      const response = await fetch(withLedger("/api/entries", key), { cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { entries: Entry[]; skipped?: SkippedRow[] };
      if (request !== entriesRequest.current) return;
      setEntries([...(data.entries ?? [])].sort(compareEntriesNewestFirst));
      setSkipped(data.skipped ?? []);
      setError(null);
      setEntriesReady(true);
    } catch (err) {
      if (request === entriesRequest.current) {
        setError(err instanceof Error && !(err instanceof TypeError) ? err.message : "โหลดรายการไม่สำเร็จ");
      }
    } finally {
      if (request === entriesRequest.current) {
        loadingKey.current = "";
        setLoadingEntries(false);
      }
    }
  }, []);

  const applyStatus = useCallback(async (ledgerKey: string, reload = true) => {
    const request = ++statusRequest.current;
    checkingStatus.current = true;
    try {
      const response = await fetch(withLedger("/api/status", ledgerKey), { cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response));
      const nextStatus = (await response.json()) as StatusResponse;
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
      const changed = selected !== ledgerRef.current;
      const availableLedger = nextStatus.configured && !nextStatus.sheetError &&
        available.some((item) => item.key === selected);
      if (changed || !availableLedger) resetEntries();
      setLedgerState(selected);
      ledgerRef.current = selected;
      if (selected && !requestedMissing) writeActiveLedger(selected);
      setStatus(nextStatus);
      setError(requestedMissing ? nextStatus.sheetError || "ชีตนี้ใช้ไม่ได้แล้ว" : nextStatus.sheetError);
      if (availableLedger && (reload || changed)) void fetchEntries(selected);
    } catch (err) {
      if (request === statusRequest.current) {
        setError(err instanceof Error && !(err instanceof TypeError) ? err.message : "เชื่อม Google Sheet ไม่สำเร็จ");
      }
    } finally {
      if (request === statusRequest.current) {
        checkingStatus.current = false;
        setReady(true);
        setSwitching(false);
      }
    }
  }, [fetchEntries, resetEntries]);

  const canRecord =
    Boolean(status?.configured) &&
    !status?.sheetError &&
    Boolean(ledger) &&
    (status?.ledgers?.some((item) => item.key === ledger) ?? false);

  const loadEntries = useCallback(async () => {
    if (canRecord && !switching) await fetchEntries(ledger);
  }, [canRecord, switching, ledger, fetchEntries]);

  const refresh = useCallback(async () => {
    if (checkingStatus.current) return;
    await applyStatus(ledgerRef.current || readActiveLedger());
  }, [applyStatus]);

  useEffect(() => {
    clearLegacyLocalRecords();
    void refresh();
    let lastResume = -Infinity;
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      const now = performance.now();
      if (now - lastResume < 1000) return;
      lastResume = now;
      void refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const setLedger = useCallback(
    (key: string) => {
      if (!key || key === ledger) return;
      setSwitching(true);
      setLedgerState(key);
      ledgerRef.current = key;
      writeActiveLedger(key);
      resetEntries();
      setError(null);
      void applyStatus(key);
    },
    [applyStatus, ledger, resetEntries],
  );

  // A read started before a successful write may still contain the old rows.
  const reconcileWrite = useCallback((key: string) => {
    if (loadingKey.current !== key) return;
    loadingKey.current = "";
    void fetchEntries(key);
  }, [fetchEntries]);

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
      if (ledgerRef.current !== ledger) return;
      reconcileWrite(ledger);
      setEntries((current) =>
        [data.entry, ...current.filter((item) => item.id !== data.entry.id)].sort(compareEntriesNewestFirst),
      );
      setEntriesReady(true);
    },
    [canRecord, ledger, reconcileWrite],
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
      if (ledgerRef.current !== ledger) return;
      reconcileWrite(ledger);
      setEntries((current) =>
        current.map((entry) => (entry.id === id ? data.entry : entry)).sort(compareEntriesNewestFirst),
      );
    },
    [canRecord, ledger, reconcileWrite],
  );

  const removeEntry = useCallback(
    async (id: string) => {
      if (!canRecord) throw new Error("เพิ่มชีตก่อนจึงจะบันทึกได้");
      const response = await fetch(withLedger(`/api/entries/${encodeURIComponent(id)}`, ledger), {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(await readError(response));
      if (ledgerRef.current !== ledger) return;
      reconcileWrite(ledger);
      setEntries((current) => current.filter((entry) => entry.id !== id));
    },
    [canRecord, ledger, reconcileWrite],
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
      resetEntries();
      await applyStatus(data.ledger.key);
    },
    [applyStatus, resetEntries, status?.serviceAccountEmail],
  );

  const renameSheet = useCallback(
    async (key: string, label: string) => {
      const response = await fetch("/api/ledgers", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, label }),
      });
      if (!response.ok) throw new Error(await readError(response));
      await applyStatus(ledgerRef.current, false);
    },
    [applyStatus],
  );

  const unlinkSheet = useCallback(
    async (key: string) => {
      const response = await fetch(withLedger("/api/ledgers", key), { method: "DELETE" });
      if (!response.ok) throw new Error(await readError(response));
      const remaining = (status?.ledgers ?? []).filter((item) => item.key !== key);
      const nextKey = key === ledgerRef.current ? remaining[0]?.key || "" : ledgerRef.current;
      resetEntries();
      await applyStatus(nextKey);
    },
    [applyStatus, resetEntries, status?.ledgers],
  );

  const setSheetTab = useCallback(
    async (key: string, tab: string) => {
      const response = await fetch("/api/ledgers", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, tab }),
      });
      if (!response.ok) throw new Error(await readError(response));
      resetEntries();
      await applyStatus(ledgerRef.current);
    },
    [applyStatus, resetEntries],
  );

  const value = useMemo<LedgerContextValue>(
    () => ({
      ready,
      entriesReady,
      loadingEntries,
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
      loadingEntries,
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
