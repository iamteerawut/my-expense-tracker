export type Ledger = {
  key: string;
  label: string;
  sheetId: string;
  tab: string;
};

export function configuredLedgers(): Ledger[] {
  return [];
}

export function ledgerKeyFromRequest(request: Request): string | null {
  return new URL(request.url).searchParams.get("ledger");
}
