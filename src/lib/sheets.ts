import { JWT } from "google-auth-library";
import { bangkokNowIso } from "./bangkok";
import { catalogLedgers, resolveCatalogLedger } from "./ledger-catalog";
import type { Entry, EntryInput } from "./types";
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

let authClient: JWT | null = null;
let authEmail = "";
const titleCache = new Map<string, { title: string; sheetId: number; at: number }>();
const catalogHostIds = new Set<string>();
let storedLedgersCache: {
  at: number;
  ledgers: { key: string; label: string; sheetId: string }[];
} | null = null;

type StoredLedger = { key: string; label: string; sheetId: string };

type SheetConfig = {
  sheetId: string;
  clientEmail: string;
  privateKey: string;
};

type SheetRow = {
  rowNumber: number;
  entry: Entry;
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

async function readConfig(ledgerKey?: string | null): Promise<SheetConfig> {
  const { clientEmail, privateKey } = readCredentials();
  const ledger = await resolveCatalogLedger(ledgerKey);
  if (!ledger) {
    throw new SheetError("รหัส Google Sheet ไม่ถูกต้อง", 500);
  }
  return { sheetId: ledger.sheetId, clientEmail, privateKey };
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

async function googleFetch(
  config: SheetConfig,
  url: string,
  init: RequestInit = {},
  deniedMessage = "เปิดชีตไม่ได้ ตรวจว่ารหัสชีตถูกต้อง และแชร์ชีตให้บัญชีบริการเป็นผู้แก้ไขแล้ว",
): Promise<unknown> {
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

  if (!response.ok) {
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
    throw new SheetError("เชื่อม Google Sheet ไม่สำเร็จ ลองใหม่อีกครั้ง", 502);
  }

  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text) as unknown;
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

async function firstSheetTitle(config: SheetConfig): Promise<{ title: string; sheetId: number }> {
  const cached = titleCache.get(config.sheetId);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
    return { title: cached.title, sheetId: cached.sheetId };
  }
  const sheets = await spreadsheetSheets(config);
  const first = sheets.find((sheet) => sheet.title !== REGISTRY_TITLE) ?? sheets[0];
  if (!first) {
    throw new SheetError("ไม่พบแผ่นงานใน Google Sheet", 502);
  }
  titleCache.set(config.sheetId, { title: first.title, sheetId: first.sheetId, at: Date.now() });
  return { title: first.title, sheetId: first.sheetId };
}

function headerIndex(headerRow: unknown[]): Record<(typeof SHEET_HEADERS)[number], number> | null {
  const labels = headerRow.map((cell) => String(cell ?? "").trim().toLowerCase());
  const index = {} as Record<(typeof SHEET_HEADERS)[number], number>;
  for (const header of SHEET_HEADERS) {
    const found = labels.indexOf(header);
    if (found === -1) return null;
    index[header] = found;
  }
  return index;
}

function cell(row: unknown[], index: number): string {
  const value = row[index];
  if (value === undefined || value === null) return "";
  return String(value).trim();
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

async function readTable(config: SheetConfig): Promise<{
  title: string;
  sheetNumericId: number;
  rows: SheetRow[];
}> {
  const sheet = await firstSheetTitle(config);
  const range = encodeURIComponent(`${quoteSheetTitle(sheet.title)}!A:G`);
  const data = (await sheetsFetch(config, `/values/${range}`)) as {
    values?: unknown[][];
  };
  const values = data.values ?? [];

  if (values.length === 0) {
    await writeHeaders(config, sheet.title);
    return { title: sheet.title, sheetNumericId: sheet.sheetId, rows: [] };
  }

  let index = headerIndex(values[0] ?? []);
  if (!index) {
    await sheetsFetch(config, ":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: [
          {
            insertDimension: {
              range: {
                sheetId: sheet.sheetId,
                dimension: "ROWS",
                startIndex: 0,
                endIndex: 1,
              },
              inheritFromBefore: false,
            },
          },
        ],
      }),
    });
    await writeHeaders(config, sheet.title);
    const refreshed = (await sheetsFetch(config, `/values/${range}`)) as { values?: unknown[][] };
    const nextValues = refreshed.values ?? [];
    index = headerIndex(nextValues[0] ?? []);
    if (!index) {
      throw new SheetError("หัวตารางในชีตไม่ตรงกับที่แอปใช้", 502);
    }
    const repaired: SheetRow[] = [];
    for (let i = 1; i < nextValues.length; i += 1) {
      const entry = parseRow(nextValues[i] ?? [], index);
      if (entry) repaired.push({ rowNumber: i + 1, entry });
    }
    return { title: sheet.title, sheetNumericId: sheet.sheetId, rows: repaired };
  }

  const rows: SheetRow[] = [];
  for (let i = 1; i < values.length; i += 1) {
    const entry = parseRow(values[i] ?? [], index);
    if (entry) rows.push({ rowNumber: i + 1, entry });
  }
  return { title: sheet.title, sheetNumericId: sheet.sheetId, rows };
}

async function ensureHeaders(config: SheetConfig, title: string) {
  const range = encodeURIComponent(`${quoteSheetTitle(title)}!A1:G1`);
  const data = (await sheetsFetch(config, `/values/${range}`)) as { values?: unknown[][] };
  const header = data.values?.[0] ?? [];
  if (header.length === 0) {
    await writeHeaders(config, title);
    return;
  }
  if (!headerIndex(header)) {
    throw new SheetError("หัวตารางในชีตไม่ตรงกับที่แอปใช้", 502);
  }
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

export async function listSheetEntries(ledgerKey?: string | null): Promise<Entry[]> {
  const config = await readConfig(ledgerKey);
  const table = await readTable(config);
  return table.rows.map((row) => row.entry).sort(compareEntriesNewestFirst);
}

export async function createSheetEntry(
  input: EntryInput,
  ledgerKey?: string | null,
): Promise<Entry> {
  const config = await readConfig(ledgerKey);
  const sheet = await firstSheetTitle(config);
  await ensureHeaders(config, sheet.title);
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
  const config = await readConfig(ledgerKey);
  const table = await readTable(config);
  const found = table.rows.find((row) => row.entry.id === id);
  if (!found) throw new SheetError("ไม่พบรายการนี้", 404);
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
  const config = await readConfig(ledgerKey);
  const table = await readTable(config);
  const found = table.rows.find((row) => row.entry.id === id);
  if (!found) throw new SheetError("ไม่พบรายการนี้", 404);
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
    const config = await readConfig(ledgerKey);
    await firstSheetTitle(config);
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
  const ids = new Set(catalogHostIds);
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

async function readCatalog(config: SheetConfig): Promise<StoredLedger[] | null> {
  const sheets = await spreadsheetSheets(config);
  if (!sheets.some((sheet) => sheet.title === REGISTRY_TITLE)) return null;
  const range = encodeURIComponent(`${quoteSheetTitle(REGISTRY_TITLE)}!A:C`);
  const data = (await sheetsFetch(config, `/values/${range}`)) as { values?: unknown[][] };
  const rows = data.values ?? [];
  const ledgers: StoredLedger[] = [];
  for (const row of rows.slice(1)) {
    const key = String(row[0] ?? "").trim();
    const label = String(row[1] ?? "").trim();
    const sheetId = String(row[2] ?? "").trim();
    if (key && label && sheetId) ledgers.push({ key, label, sheetId });
  }
  return ledgers;
}

async function writeCatalog(config: SheetConfig, ledgers: StoredLedger[]): Promise<void> {
  const sheets = await spreadsheetSheets(config);
  if (!sheets.some((sheet) => sheet.title === REGISTRY_TITLE)) {
    await sheetsFetch(config, ":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: REGISTRY_TITLE, hidden: true } } }],
      }),
    });
  }
  const clearRange = encodeURIComponent(`${quoteSheetTitle(REGISTRY_TITLE)}!A:C`);
  await sheetsFetch(config, `/values/${clearRange}:clear`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  const values = [["key", "label", "sheetId"], ...ledgers.map((ledger) => [ledger.key, ledger.label, ledger.sheetId])];
  const writeRange = encodeURIComponent(`${quoteSheetTitle(REGISTRY_TITLE)}!A1:C${values.length}`);
  await sheetsFetch(config, `/values/${writeRange}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values }),
  });
}

export async function readStoredLedgers(): Promise<StoredLedger[]> {
  if (!isSheetConfigured()) return [];
  if (storedLedgersCache && Date.now() - storedLedgersCache.at < 15_000) {
    return storedLedgersCache.ledgers;
  }

  const credentials = readCredentials();
  const probe = { sheetId: "registry", ...credentials };
  const spreadsheetIds = await listDriveSpreadsheets(probe);
  const groups: StoredLedger[][] = [];
  for (const sheetId of spreadsheetIds) {
    try {
      const rows = await readCatalog({ sheetId, ...credentials });
      if (!rows) continue;
      catalogHostIds.add(sheetId);
      groups.push(rows);
    } catch {
      // Skip spreadsheets the service account can list but cannot read.
    }
  }
  const ledgers = mergeStoredLedgers(groups);
  storedLedgersCache = { at: Date.now(), ledgers };
  return ledgers;
}

export async function prepareExternalSheet(sheetId: string): Promise<void> {
  const config = configForSheet(sheetId);
  const sheet = await firstSheetTitle(config);
  await ensureHeaders(config, sheet.title);
}

export async function appendStoredLedger(ledger: StoredLedger): Promise<void> {
  const existing = await readStoredLedgers();
  const next = mergeStoredLedgers([existing, [ledger]]);
  catalogHostIds.add(ledger.sheetId);
  storedLedgersCache = null;

  await writeCatalog(configForSheet(ledger.sheetId), next);

  for (const hostId of catalogHostIds) {
    if (hostId === ledger.sheetId) continue;
    try {
      await writeCatalog(configForSheet(hostId), next);
    } catch {
      // Keep the catalog on the sheet just added even if an older host is unavailable.
    }
  }

  storedLedgersCache = { at: Date.now(), ledgers: next };
}

export async function listCatalogLedgers() {
  return catalogLedgers();
}
