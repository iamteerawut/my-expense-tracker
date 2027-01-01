import { findEntryRow } from "./sheet-locate";
import { JWT } from "google-auth-library";
import { bangkokNowIso } from "./bangkok";
import { resolveCatalogLedger } from "./ledger-catalog";
import { matchSheetHeaders } from "./sheet-headers";
import type { Entry, EntryInput, SkippedRow } from "./types";
import { SHEET_HEADERS } from "./types";
import {
  compareEntriesNewestFirst,
  normalizeType,
  parseAmountCell,
  parseEntryId,
} from "./validate";

const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.metadata.readonly";
const REGISTRY_TITLE = "app-ledgers";
const CATALOG_TTL_MS = 60_000;
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);

let authClient: JWT | null = null;
let authEmail = "";
const confirmedHeaders = new Map<string, number>();
const titleCache = new Map<string, { title: string; sheetId: number; at: number }>();
let catalogHostId: string | null = null;
let storedLedgersCache: {
  at: number;
  ledgers: StoredLedger[];
} | null = null;

export type StoredLedger = { key: string; label: string; sheetId: string; tab: string };

type SheetConfig = {
  sheetId: string;
  clientEmail: string;
  privateKey: string;
};

type SheetRow = {
  rowNumber: number;
  entry: Entry;
};

type SheetTable = {
  title: string;
  sheetNumericId: number;
  rows: SheetRow[];
  skipped: SkippedRow[];
};

export class SheetError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export function missingSheetSecrets(): string[] {
  const missing: string[] = [];
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()) {
    missing.push("GOOGLE_SERVICE_ACCOUNT_JSON");
  }
  return missing;
}

export function isSheetConfigured(): boolean {
  return missingSheetSecrets().length === 0;
}

function readCredentials(): { clientEmail: string; privateKey: string } {
  const missing = missingSheetSecrets();
  if (missing.length > 0) {
    throw new SheetError("ยังไม่ได้เชื่อม Google Sheet", 503);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? "");
  } catch {
    throw new SheetError("คีย์บัญชีบริการไม่ใช่ JSON ที่ถูกต้อง", 500);
  }
  if (!parsed || typeof parsed !== "object") {
    throw new SheetError("คีย์บัญชีบริการไม่ครบ", 500);
  }
  const creds = parsed as Record<string, unknown>;
  const clientEmail = typeof creds.client_email === "string" ? creds.client_email.trim() : "";
  let privateKey = typeof creds.private_key === "string" ? creds.private_key : "";
  privateKey = privateKey.replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey.includes("BEGIN PRIVATE KEY")) {
    throw new SheetError("คีย์บัญชีบริการไม่ครบ", 500);
  }
  return { clientEmail, privateKey };
}

export function serviceAccountEmail(): string | null {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()) return null;
  try {
    const parsed = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON) as { client_email?: unknown };
    return typeof parsed.client_email === "string" && parsed.client_email.trim()
      ? parsed.client_email.trim()
      : null;
  } catch {
    return null;
  }
}

async function readConfig(ledgerKey?: string | null): Promise<{ config: SheetConfig; tab: string }> {
  const { clientEmail, privateKey } = readCredentials();
  const requested = ledgerKey?.trim() ?? "";
  if (!requested) {
    throw new SheetError("กรุณาเลือกชีต", 400);
  }
  const ledger = await resolveCatalogLedger(requested);
  if (!ledger) {
    throw new SheetError("ชีตนี้ใช้ไม่ได้แล้ว", 404);
  }
  return { config: { sheetId: ledger.sheetId, clientEmail, privateKey }, tab: ledger.tab };
}

function configForSheet(sheetId: string): SheetConfig {
  const { clientEmail, privateKey } = readCredentials();
  return { sheetId, clientEmail, privateKey };
}

async function accessToken(config: SheetConfig): Promise<string> {
  if (!authClient || authEmail !== config.clientEmail) {
    authClient = new JWT({
      email: config.clientEmail,
      key: config.privateKey,
      scopes: [SHEETS_SCOPE, DRIVE_SCOPE],
    });
    authEmail = config.clientEmail;
  }
  const token = await authClient.getAccessToken();
  if (!token.token) {
    throw new SheetError("ยืนยันตัวตนกับ Google ไม่สำเร็จ", 502);
  }
  return token.token;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryDelay(response: Response, attempt: number): number {
  const retryAfter = response.headers.get("retry-after");
  const seconds = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 4000);
  }
  return Math.min(400 * 2 ** attempt, 2000);
}

async function googleFetch(
  config: SheetConfig,
  url: string,
  init: RequestInit = {},
  deniedMessage = "เปิดชีตไม่ได้ ตรวจว่ารหัสชีตถูกต้อง และแชร์ชีตให้บัญชีบริการเป็นผู้แก้ไขแล้ว",
): Promise<unknown> {
  let lastError: SheetError | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const token = await accessToken(config);
    const response = await fetch(url, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });

    if (response.ok) {
      if (response.status === 204) return null;
      const text = await response.text();
      if (!text) return null;
      return JSON.parse(text) as unknown;
    }

    const text = await response.text();
    const google = readGoogleError(text);
    if (
      google.reason === "accessNotConfigured" ||
      /has not been used|is disabled|API has not been enabled/i.test(google.message)
    ) {
      const api = url.includes("drive.googleapis.com") ? "Google Drive API" : "Google Sheets API";
      throw new SheetError(`เปิด ${api} ใน Google Cloud Console แล้วลองใหม่`, 502);
    }
    if (google.reason === "storageQuotaExceeded") {
      throw new SheetError("บัญชีบริการสร้างไฟล์ใหม่ใน Drive ไม่ได้", 502);
    }
    if (response.status === 403 || response.status === 404) {
      throw new SheetError(deniedMessage, 502);
    }
    lastError = new SheetError(
      google.message || "เชื่อม Google Sheet ไม่สำเร็จ ลองใหม่อีกครั้ง",
      502,
    );
    if (!RETRY_STATUSES.has(response.status) || attempt === 2) {
      throw lastError;
    }
    await sleep(retryDelay(response, attempt));
  }
  throw lastError ?? new SheetError("เชื่อม Google Sheet ไม่สำเร็จ ลองใหม่อีกครั้ง", 502);
}

async function sheetsFetch(
  config: SheetConfig,
  path: string,
  init: RequestInit = {},
): Promise<unknown> {
  return googleFetch(
    config,
    `https://sheets.googleapis.com/v4/spreadsheets/${config.sheetId}${path}`,
    init,
  );
}

function quoteSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function spreadsheetSheets(
  config: SheetConfig,
): Promise<{ title: string; sheetId: number; index: number }[]> {
  const data = (await sheetsFetch(
    config,
    "?fields=sheets.properties(sheetId,title,index)",
  )) as {
    sheets?: { properties?: { sheetId?: number; title?: string; index?: number } }[];
  };
  return (data.sheets ?? [])
    .map((sheet) => sheet.properties)
    .filter((properties): properties is { title: string; sheetId: number; index?: number } =>
      Boolean(properties?.title) && typeof properties?.sheetId === "number",
    )
    .map((properties) => ({
      title: properties.title,
      sheetId: properties.sheetId,
      index: properties.index ?? 0,
    }))
    .sort((a, b) => a.index - b.index);
}

export async function listDataTabs(sheetId: string): Promise<string[]> {
  const sheets = await spreadsheetSheets(configForSheet(sheetId));
  return sheets.filter((sheet) => sheet.title !== REGISTRY_TITLE).map((sheet) => sheet.title);
}

async function dataSheetTitle(
  config: SheetConfig,
  preferredTab = "",
): Promise<{ title: string; sheetId: number }> {
  const cacheKey = `${config.sheetId}:${preferredTab}`;
  const cached = titleCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
    return { title: cached.title, sheetId: cached.sheetId };
  }
  const sheets = await spreadsheetSheets(config);
  const dataSheets = sheets.filter((sheet) => sheet.title !== REGISTRY_TITLE);
  const selected = preferredTab
    ? dataSheets.find((sheet) => sheet.title === preferredTab)
    : (dataSheets[0] ?? sheets[0]);
  if (!selected) {
    throw new SheetError(
      preferredTab ? "ไม่พบแผ่นงานที่เลือกในชีตนี้" : "ไม่พบแผ่นงานใน Google Sheet",
      502,
    );
  }
  titleCache.set(cacheKey, { title: selected.title, sheetId: selected.sheetId, at: Date.now() });
  return { title: selected.title, sheetId: selected.sheetId };
}

function cell(row: unknown[], index: number): string {
  const value = row[index];
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function rowIsEmpty(row: unknown[]): boolean {
  return row.every((value) => String(value ?? "").trim() === "");
}

function skipReason(
  row: unknown[],
  index: Record<(typeof SHEET_HEADERS)[number], number>,
): string {
  const id = parseEntryId(cell(row, index.id));
  const date = cell(row, index.date);
  const name = cell(row, index.name);
  const type = normalizeType(cell(row, index.type));
  const amount = parseAmountCell(row[index.amount] ?? cell(row, index.amount));
  if (!id) return "รหัสรายการไม่ถูกต้อง";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "วันที่ไม่ถูกต้อง";
  if (!name) return "ไม่มีชื่อรายการ";
  if (!type) return "ประเภทไม่ถูกต้อง";
  if (amount === null) return "จำนวนเงินไม่ถูกต้อง";
  return "ข้อมูลไม่ครบ";
}

function parseRow(
  row: unknown[],
  index: Record<(typeof SHEET_HEADERS)[number], number>,
): Entry | null {
  const id = parseEntryId(cell(row, index.id));
  const date = cell(row, index.date);
  const timeRaw = cell(row, index.time);
  const name = cell(row, index.name);
  const type = normalizeType(cell(row, index.type));
  const amount = parseAmountCell(row[index.amount] ?? cell(row, index.amount));
  const created = cell(row, index.created_at);
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !name || !type || amount === null) {
    return null;
  }
  const time = timeRaw.length >= 5 ? timeRaw.slice(0, 5) : timeRaw;
  return {
    id,
    date,
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "",
    name,
    type,
    amount,
    created_at: created || `${date}T00:00:00+07:00`,
  };
}

async function readTable(config: SheetConfig, tab: string): Promise<SheetTable> {
  const sheet = await dataSheetTitle(config, tab);
  const range = encodeURIComponent(`${quoteSheetTitle(sheet.title)}!A:G`);
  const data = (await sheetsFetch(config, `/values/${range}`)) as {
    values?: unknown[][];
  };
  const values = data.values ?? [];

  if (values.length === 0) {
    confirmedHeaders.delete(JSON.stringify([config.sheetId, sheet.title]));
    return {
      title: sheet.title,
      sheetNumericId: sheet.sheetId,
      rows: [],
      skipped: [],
    };
  }

  const index = confirmHeaders(config, sheet.title, values[0] ?? []);

  const rows: SheetRow[] = [];
  const skipped: SkippedRow[] = [];
  for (let i = 1; i < values.length; i += 1) {
    const row = values[i] ?? [];
    if (rowIsEmpty(row)) continue;
    const entry = parseRow(row, index);
    if (entry) rows.push({ rowNumber: i + 1, entry });
    else skipped.push({ row: i + 1, reason: skipReason(row, index) });
  }
  return {
    title: sheet.title,
    sheetNumericId: sheet.sheetId,
    rows,
    skipped,
  };
}

function confirmHeaders(config: SheetConfig, title: string, header: unknown[]) {
  const key = JSON.stringify([config.sheetId, title]);
  const index = matchSheetHeaders(header);
  if (!index) {
    confirmedHeaders.delete(key);
    throw new SheetError("หัวตารางในชีตไม่ตรงกับที่แอปใช้", 502);
  }
  confirmedHeaders.set(key, Date.now());
  return index;
}

async function readRange(config: SheetConfig, title: string, cells: string) {
  const range = encodeURIComponent(`${quoteSheetTitle(title)}!${cells}`);
  const data = (await sheetsFetch(config, `/values/${range}`)) as { values?: unknown[][] };
  return data.values ?? [];
}

async function ensureHeaders(config: SheetConfig, title: string) {
  const [header = []] = await readRange(config, title, "A1:G1");
  if (header.length === 0) {
    confirmedHeaders.delete(JSON.stringify([config.sheetId, title]));
    await writeHeaders(config, title);
    confirmHeaders(config, title, [...SHEET_HEADERS]);
    return;
  }
  confirmHeaders(config, title, header);
}

async function writeHeaders(config: SheetConfig, title: string) {
  const range = encodeURIComponent(`${quoteSheetTitle(title)}!A1:G1`);
  await sheetsFetch(config, `/values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [SHEET_HEADERS] }),
  });
}

function entryValues(entry: Entry): (string | number)[] {
  return [
    entry.id,
    entry.date,
    entry.time,
    entry.name,
    entry.type,
    entry.amount,
    entry.created_at,
  ];
}

async function locateEntry(
  config: SheetConfig,
  tab: string,
  id: string,
): Promise<{ table: Pick<SheetTable, "title" | "sheetNumericId">; found: SheetRow }> {
  const { title, sheetId } = await dataSheetTitle(config, tab);
  const [header] = await readRange(config, title, "A1:G1");
  if (!header?.length) {
    confirmedHeaders.delete(JSON.stringify([config.sheetId, title]));
    throw new SheetError("ไม่พบรายการนี้", 404);
  }
  const index = confirmHeaders(config, title, header);
  const column = String.fromCharCode(65 + index.id);
  const ids = await readRange(config, title, `${column}2:${column}`);
  const rowNumber = findEntryRow(ids, id);
  if (!rowNumber) throw new SheetError("ไม่พบรายการนี้", 404);

  const [row = []] = await readRange(config, title, `A${rowNumber}:G${rowNumber}`);
  if (parseEntryId(cell(row, index.id)) === id) {
    const entry = parseRow(row, index);
    if (!entry) throw new SheetError("ไม่พบรายการนี้", 404);
    return { table: { title, sheetNumericId: sheetId }, found: { rowNumber, entry } };
  }

  const refreshed = await readTable(config, tab);
  const moved = refreshed.rows.find((row) => row.entry.id === id);
  if (!moved) throw new SheetError("รายการนี้ถูกย้ายหรือลบไปแล้ว รีเฟรชแล้วลองใหม่", 409);
  return { table: refreshed, found: moved };
}

export async function listSheetEntries(
  ledgerKey?: string | null,
): Promise<{ entries: Entry[]; skipped: SkippedRow[] }> {
  const { config, tab } = await readConfig(ledgerKey);
  const table = await readTable(config, tab);
  return {
    entries: table.rows.map((row) => row.entry).sort(compareEntriesNewestFirst),
    skipped: table.skipped,
  };
}

export async function createSheetEntry(
  input: EntryInput,
  ledgerKey?: string | null,
): Promise<Entry> {
  const { config, tab } = await readConfig(ledgerKey);
  const sheet = await dataSheetTitle(config, tab);
  const confirmedAt = confirmedHeaders.get(JSON.stringify([config.sheetId, sheet.title]));
  if (!confirmedAt || Date.now() - confirmedAt >= 60_000) {
    await ensureHeaders(config, sheet.title);
  }
  const entry: Entry = {
    id: crypto.randomUUID(),
    ...input,
    created_at: bangkokNowIso(),
  };
  const range = encodeURIComponent(`${quoteSheetTitle(sheet.title)}!A:G`);
  await sheetsFetch(
    config,
    `/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ values: [entryValues(entry)] }),
    },
  );
  return entry;
}

export async function updateSheetEntry(
  id: string,
  input: EntryInput,
  ledgerKey?: string | null,
): Promise<Entry> {
  const { config, tab } = await readConfig(ledgerKey);
  const { table, found } = await locateEntry(config, tab, id);
  const entry: Entry = {
    ...found.entry,
    ...input,
    id: found.entry.id,
    created_at: found.entry.created_at,
  };
  const range = encodeURIComponent(
    `${quoteSheetTitle(table.title)}!A${found.rowNumber}:G${found.rowNumber}`,
  );
  await sheetsFetch(config, `/values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [entryValues(entry)] }),
  });
  return entry;
}

export async function deleteSheetEntry(id: string, ledgerKey?: string | null): Promise<void> {
  const { config, tab } = await readConfig(ledgerKey);
  const { table, found } = await locateEntry(config, tab, id);
  await sheetsFetch(config, ":batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: table.sheetNumericId,
              dimension: "ROWS",
              startIndex: found.rowNumber - 1,
              endIndex: found.rowNumber,
            },
          },
        },
      ],
    }),
  });
}

export async function probeSheet(ledgerKey?: string | null): Promise<string | null> {
  if (!isSheetConfigured()) return null;
  try {
    const { config, tab } = await readConfig(ledgerKey);
    await dataSheetTitle(config, tab);
    return null;
  } catch (error) {
    if (error instanceof SheetError) return error.message;
    return "เชื่อม Google Sheet ไม่สำเร็จ";
  }
}

export function sheetErrorResponse(error: unknown) {
  if (error instanceof SheetError) {
    return { message: error.message, status: error.status };
  }
  return { message: "เชื่อม Google Sheet ไม่สำเร็จ", status: 502 };
}

function readGoogleError(text: string): { message: string; reason: string } {
  try {
    const parsed = JSON.parse(text) as {
      error?: { message?: string; errors?: { reason?: string; message?: string }[] };
    };
    return {
      message: parsed.error?.message ?? parsed.error?.errors?.[0]?.message ?? "",
      reason: parsed.error?.errors?.[0]?.reason ?? "",
    };
  } catch {
    return { message: "", reason: "" };
  }
}

function mergeStoredLedgers(groups: StoredLedger[][]): StoredLedger[] {
  const ledgers: StoredLedger[] = [];
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const group of groups) {
    for (const item of group) {
      if (ids.has(item.sheetId) || keys.has(item.key)) continue;
      ledgers.push(item);
      ids.add(item.sheetId);
      keys.add(item.key);
    }
  }
  return ledgers;
}

async function listDriveSpreadsheets(config: SheetConfig): Promise<string[]> {
  const ids = new Set<string>();
  if (catalogHostId) ids.add(catalogHostId);
  let pageToken = "";
  do {
    const params = new URLSearchParams({
      q: "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false",
      fields: "nextPageToken,files(id)",
      pageSize: "100",
      spaces: "drive",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const data = (await googleFetch(
      config,
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      {},
      "เปิด Google Drive API ในโปรเจกต์เดียวกับ Google Sheets API แล้วลองใหม่",
    )) as { files?: { id?: string }[]; nextPageToken?: string };
    for (const file of data.files ?? []) {
      if (file.id) ids.add(file.id);
    }
    pageToken = data.nextPageToken ?? "";
  } while (pageToken);
  return [...ids];
}

function parseCatalogRows(rows: unknown[][]): StoredLedger[] {
  const ledgers: StoredLedger[] = [];
  for (const row of rows.slice(1)) {
    const key = String(row[0] ?? "").trim();
    const label = String(row[1] ?? "").trim();
    const sheetId = String(row[2] ?? "").trim();
    const tab = String(row[3] ?? "").trim();
    if (key && label && sheetId) ledgers.push({ key, label, sheetId, tab });
  }
  return ledgers;
}

async function readCatalog(config: SheetConfig): Promise<StoredLedger[] | null> {
  const sheets = await spreadsheetSheets(config);
  if (!sheets.some((sheet) => sheet.title === REGISTRY_TITLE)) return null;
  const range = encodeURIComponent(`${quoteSheetTitle(REGISTRY_TITLE)}!A:D`);
  const data = (await sheetsFetch(config, `/values/${range}`)) as { values?: unknown[][] };
  return parseCatalogRows(data.values ?? []);
}

async function ensureRegistryTab(config: SheetConfig): Promise<void> {
  const sheets = await spreadsheetSheets(config);
  if (sheets.some((sheet) => sheet.title === REGISTRY_TITLE)) return;
  await sheetsFetch(config, ":batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      requests: [{ addSheet: { properties: { title: REGISTRY_TITLE, hidden: true } } }],
    }),
  });
}

async function writeCatalog(config: SheetConfig, ledgers: StoredLedger[]): Promise<void> {
  await ensureRegistryTab(config);
  const previous = (await sheetsFetch(
    config,
    `/values/${encodeURIComponent(`${quoteSheetTitle(REGISTRY_TITLE)}!A:D`)}`,
  )) as { values?: unknown[][] };
  const previousCount = previous.values?.length ?? 0;
  const values = [
    ["key", "label", "sheetId", "tab"],
    ...ledgers.map((ledger) => [ledger.key, ledger.label, ledger.sheetId, ledger.tab]),
  ];
  const writeRange = encodeURIComponent(`${quoteSheetTitle(REGISTRY_TITLE)}!A1:D${values.length}`);
  await sheetsFetch(config, `/values/${writeRange}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values }),
  });
  if (previousCount > values.length) {
    const extraRange = encodeURIComponent(
      `${quoteSheetTitle(REGISTRY_TITLE)}!A${values.length + 1}:D${previousCount}`,
    );
    await sheetsFetch(config, `/values/${extraRange}:clear`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  }
}

async function deleteRegistryTab(config: SheetConfig): Promise<void> {
  const sheets = await spreadsheetSheets(config);
  const registry = sheets.find((sheet) => sheet.title === REGISTRY_TITLE);
  if (!registry) return;
  if (sheets.length <= 1) {
    await sheetsFetch(config, `/values/${encodeURIComponent(`${quoteSheetTitle(REGISTRY_TITLE)}!A:D`)}:clear`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    return;
  }
  await sheetsFetch(config, ":batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      requests: [{ deleteSheet: { sheetId: registry.sheetId } }],
    }),
  });
}

function rememberCatalog(hostId: string, ledgers: StoredLedger[]) {
  catalogHostId = hostId;
  storedLedgersCache = { at: Date.now(), ledgers };
}

export function invalidateStoredLedgers() {
  storedLedgersCache = null;
}

async function consolidateCatalog(
  hosts: { sheetId: string; ledgers: StoredLedger[] }[],
): Promise<StoredLedger[]> {
  const ledgers = mergeStoredLedgers(hosts.map((host) => host.ledgers));
  const preferred =
    hosts.find((host) => host.ledgers.length > 0)?.sheetId ?? hosts[0]?.sheetId ?? null;
  if (!preferred) return ledgers;
  await writeCatalog(configForSheet(preferred), ledgers);
  for (const host of hosts) {
    if (host.sheetId === preferred) continue;
    try {
      await deleteRegistryTab(configForSheet(host.sheetId));
    } catch {
      // Keep the catalog on the chosen host even if an older copy cannot be removed yet.
    }
  }
  rememberCatalog(preferred, ledgers);
  return ledgers;
}

async function scanCatalog(): Promise<StoredLedger[]> {
  const credentials = readCredentials();
  const probe = { sheetId: "registry", ...credentials };
  const spreadsheetIds = await listDriveSpreadsheets(probe);
  const hosts: { sheetId: string; ledgers: StoredLedger[] }[] = [];
  for (let i = 0; i < spreadsheetIds.length; i += 4) {
    const batch = await Promise.all(spreadsheetIds.slice(i, i + 4).map(async (sheetId) => {
      try {
        const ledgers = await readCatalog({ sheetId, ...credentials });
        return ledgers ? { sheetId, ledgers } : null;
      } catch {
        // Skip spreadsheets the service account can list but cannot read.
        return null;
      }
    }));
    for (const host of batch) if (host) hosts.push(host);
  }
  if (hosts.length === 0) {
    catalogHostId = null;
    storedLedgersCache = { at: Date.now(), ledgers: [] };
    return [];
  }
  if (hosts.length === 1) {
    rememberCatalog(hosts[0].sheetId, hosts[0].ledgers);
    return hosts[0].ledgers;
  }
  return consolidateCatalog(hosts);
}

export async function readStoredLedgers(): Promise<StoredLedger[]> {
  if (!isSheetConfigured()) return [];
  if (storedLedgersCache && Date.now() - storedLedgersCache.at < CATALOG_TTL_MS) {
    return storedLedgersCache.ledgers;
  }

  if (catalogHostId) {
    try {
      const rows = await readCatalog(configForSheet(catalogHostId));
      if (rows) {
        rememberCatalog(catalogHostId, rows);
        return rows;
      }
    } catch {
      catalogHostId = null;
    }
  }

  return scanCatalog();
}

export async function prepareExternalSheet(sheetId: string, tab = ""): Promise<string> {
  const config = configForSheet(sheetId);
  const tabs = (await spreadsheetSheets(config))
    .filter((sheet) => sheet.title !== REGISTRY_TITLE)
    .map((sheet) => sheet.title);
  if (tabs.length === 0) {
    throw new SheetError("ไม่พบแผ่นงานใน Google Sheet", 502);
  }
  if (tabs.length > 1 && !tab) {
    throw new SheetError("เลือกแผ่นงานที่จะใช้บันทึก", 400);
  }
  const selected = tab || tabs[0] || "";
  if (!tabs.includes(selected)) {
    throw new SheetError("ไม่พบแผ่นงานที่เลือกในชีตนี้", 400);
  }
  titleCache.delete(`${sheetId}:`);
  titleCache.delete(`${sheetId}:${selected}`);
  await ensureHeaders(config, selected);
  return selected;
}

async function persistCatalog(next: StoredLedger[], preferredHost?: string): Promise<void> {
  const hostId = preferredHost || catalogHostId || next[0]?.sheetId || null;
  if (!hostId) {
    storedLedgersCache = { at: Date.now(), ledgers: [] };
    return;
  }
  await writeCatalog(configForSheet(hostId), next);
  rememberCatalog(hostId, next);
}

export async function appendStoredLedger(ledger: StoredLedger): Promise<void> {
  const existing = await readStoredLedgers();
  const next = mergeStoredLedgers([existing, [ledger]]);
  storedLedgersCache = null;
  const hostId = catalogHostId || ledger.sheetId;
  await persistCatalog(next, hostId);
}

export async function renameStoredLedger(key: string, label: string): Promise<StoredLedger> {
  const existing = await readStoredLedgers();
  const current = existing.find((ledger) => ledger.key === key);
  if (!current) throw new SheetError("ชีตนี้ใช้ไม่ได้แล้ว", 404);
  const next = existing.map((ledger) => (ledger.key === key ? { ...ledger, label } : ledger));
  storedLedgersCache = null;
  await persistCatalog(next);
  return { ...current, label };
}

export async function updateStoredLedgerTab(key: string, tab: string): Promise<StoredLedger> {
  const existing = await readStoredLedgers();
  const current = existing.find((ledger) => ledger.key === key);
  if (!current) throw new SheetError("ชีตนี้ใช้ไม่ได้แล้ว", 404);
  const selected = await prepareExternalSheet(current.sheetId, tab);
  const next = existing.map((ledger) =>
    ledger.key === key ? { ...ledger, tab: selected } : ledger,
  );
  storedLedgersCache = null;
  await persistCatalog(next);
  return { ...current, tab: selected };
}

export async function unlinkStoredLedger(key: string): Promise<void> {
  const existing = await readStoredLedgers();
  const current = existing.find((ledger) => ledger.key === key);
  if (!current) throw new SheetError("ชีตนี้ใช้ไม่ได้แล้ว", 404);
  const next = existing.filter((ledger) => ledger.key !== key);
  storedLedgersCache = null;
  const hostStillListed = next.some((ledger) => ledger.sheetId === catalogHostId);
  if (next.length === 0) {
    if (catalogHostId) {
      await persistCatalog([], catalogHostId);
    }
    return;
  }
  if (catalogHostId && !hostStillListed && current.sheetId === catalogHostId) {
    const nextHost = next[0]?.sheetId;
    if (!nextHost) return;
    await persistCatalog(next, nextHost);
    try {
      await deleteRegistryTab(configForSheet(current.sheetId));
    } catch {
      // The remaining host already has the catalog.
    }
    return;
  }
  await persistCatalog(next);
}
