export function formatBaht(amount: number): string {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").replace(/\s/g, "").trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0 || value > 99_999_999.99) return null;
  return Math.round(value * 100) / 100;
}

export function totals(entries: { type: "income" | "expense"; amount: number }[]) {
  let income = 0;
  let expense = 0;
  for (const entry of entries) {
    if (entry.type === "income") income += entry.amount;
    else expense += entry.amount;
  }
  income = Math.round(income * 100) / 100;
  expense = Math.round(expense * 100) / 100;
  return {
    income,
    expense,
    balance: Math.round((income - expense) * 100) / 100,
  };
}
