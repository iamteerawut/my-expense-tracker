import { sampleEntries } from "./sample";
import type { Entry, EntryInput, PublicLedger } from "./types";
import { compareEntriesNewestFirst } from "./validate";
import { bangkokNowIso } from "./bangkok";

const STORAGE_PREFIX = "teerawut-ledger-v3";
const ACTIVE_KEY = "teerawut-ledger-active";
const EXTRA_KEY = "teerawut-ledger-extra";

type LocalState = {
  seeded: boolean;
  entries: Entry[];
};

function storageKey(ledger: string) {
  return `${STORAGE_PREFIX}:${ledger || "me"}`;
}

function emptyState(): LocalState {
  return { seeded: false, entries: [] };
}

export function readActiveLedger(): string {
  if (typeof window === "undefined") return "me";
  return window.localStorage.getItem(ACTIVE_KEY) || "me";
}

export function writeActiveLedger(ledger: string) {
  window.localStorage.setItem(ACTIVE_KEY, ledger);
}

export function readLocalLedgers(): PublicLedger[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(EXTRA_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PublicLedger[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item?.key && item?.label);
  } catch {
    return [];
  }
}

export function addLocalLedger(label: string): PublicLedger {
  const name = label.trim();
  if (!name) throw new Error("กรุณาใส่ชื่อชีต");
  const current = readLocalLedgers();
  const ledger = { key: `sheet-${current.length + 1}`, label: name };
  window.localStorage.setItem(EXTRA_KEY, JSON.stringify([...current, ledger]));
  return ledger;
}

export function readLocalState(ledger: string): LocalState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(storageKey(ledger));
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as LocalState;
    if (!parsed || !Array.isArray(parsed.entries)) return emptyState();
    return { seeded: Boolean(parsed.seeded), entries: parsed.entries };
  } catch {
    return emptyState();
  }
}

function writeLocalState(ledger: string, state: LocalState) {
  window.localStorage.setItem(storageKey(ledger), JSON.stringify(state));
}

export function loadLocalEntries(ledger: string): Entry[] {
  const state = readLocalState(ledger);
  if (!state.seeded && state.entries.length === 0) {
    const seeded = { seeded: true, entries: sampleEntries(undefined, ledger) };
    writeLocalState(ledger, seeded);
    return [...seeded.entries].sort(compareEntriesNewestFirst);
  }
  return [...state.entries].sort(compareEntriesNewestFirst);
}

export function saveLocalEntries(ledger: string, entries: Entry[]) {
  writeLocalState(ledger, { seeded: true, entries });
}

export function createLocalEntry(ledger: string, input: EntryInput): Entry {
  const entries = loadLocalEntries(ledger);
  const entry: Entry = {
    id: crypto.randomUUID(),
    ...input,
    created_at: bangkokNowIso(),
  };
  saveLocalEntries(ledger, [entry, ...entries]);
  return entry;
}

export function updateLocalEntry(ledger: string, id: string, input: EntryInput): Entry {
  const entries = loadLocalEntries(ledger);
  const current = entries.find((entry) => entry.id === id);
  if (!current) throw new Error("ไม่พบรายการนี้");
  const next: Entry = { ...current, ...input, id: current.id, created_at: current.created_at };
  saveLocalEntries(
    ledger,
    entries.map((entry) => (entry.id === id ? next : entry)),
  );
  return next;
}

export function deleteLocalEntry(ledger: string, id: string) {
  const entries = loadLocalEntries(ledger);
  saveLocalEntries(
    ledger,
    entries.filter((entry) => entry.id !== id),
  );
}

export function localEntriesForImport(ledger: string): Entry[] {
  return loadLocalEntries(ledger).filter((entry) => !entry.id.startsWith("sample-"));
}

export function clearImportedLocalEntries(ledger: string) {
  const remaining = loadLocalEntries(ledger).filter((entry) => entry.id.startsWith("sample-"));
  saveLocalEntries(ledger, remaining);
}
