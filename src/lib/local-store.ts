import { sampleEntries } from "./sample";
import type { Entry, EntryInput } from "./types";
import { compareEntriesNewestFirst } from "./validate";
import { bangkokNowIso } from "./bangkok";

const STORAGE_KEY = "teerawut-ledger-v2";

type LocalState = {
  seeded: boolean;
  entries: Entry[];
};

function emptyState(): LocalState {
  return { seeded: false, entries: [] };
}

export function readLocalState(): LocalState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as LocalState;
    if (!parsed || !Array.isArray(parsed.entries)) return emptyState();
    return { seeded: Boolean(parsed.seeded), entries: parsed.entries };
  } catch {
    return emptyState();
  }
}

function writeLocalState(state: LocalState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function loadLocalEntries(): Entry[] {
  const state = readLocalState();
  if (!state.seeded && state.entries.length === 0) {
    const seeded = { seeded: true, entries: sampleEntries() };
    writeLocalState(seeded);
    return [...seeded.entries].sort(compareEntriesNewestFirst);
  }
  return [...state.entries].sort(compareEntriesNewestFirst);
}

export function saveLocalEntries(entries: Entry[]) {
  writeLocalState({ seeded: true, entries });
}

export function createLocalEntry(input: EntryInput): Entry {
  const entries = loadLocalEntries();
  const entry: Entry = {
    id: crypto.randomUUID(),
    ...input,
    created_at: bangkokNowIso(),
  };
  saveLocalEntries([entry, ...entries]);
  return entry;
}

export function updateLocalEntry(id: string, input: EntryInput): Entry {
  const entries = loadLocalEntries();
  const current = entries.find((entry) => entry.id === id);
  if (!current) throw new Error("ไม่พบรายการนี้");
  const next: Entry = { ...current, ...input, id: current.id, created_at: current.created_at };
  saveLocalEntries(entries.map((entry) => (entry.id === id ? next : entry)));
  return next;
}

export function deleteLocalEntry(id: string) {
  const entries = loadLocalEntries();
  saveLocalEntries(entries.filter((entry) => entry.id !== id));
}

export function localEntriesForImport(): Entry[] {
  return loadLocalEntries().filter((entry) => !entry.id.startsWith("sample-"));
}

export function clearImportedLocalEntries() {
  const remaining = loadLocalEntries().filter((entry) => entry.id.startsWith("sample-"));
  saveLocalEntries(remaining);
}
