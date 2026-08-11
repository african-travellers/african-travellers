// Accounting & tax helpers: VAT/withholding math, GL mapping, journal exports.
import { db } from "@/lib/db";
import { convert } from "@/lib/fx";
import { csvCell } from "./csv";

export type TaxInput = {
  amount: number; // expense amount in its own currency
  currency: string;
  rate?: number | null; // e.g. 0.16
  inclusive?: boolean; // true = amount already contains tax
};

export type TaxResult = {
  netAmount: number; // base currency, before tax
  taxAmount: number; // base currency tax portion
  grossAmount: number; // base currency, after tax
};

/**
 * Compute base-currency gross/net/tax given a (possibly tax-inclusive) amount.
 * When no rate is supplied the gross equals the converted amount and tax is 0.
 */
export function computeTaxFields(
  amount: number,
  fromCurrency: string,
  baseCurrency: string,
  rate?: number | null,
  inclusive: boolean = true
): TaxResult {
  const gross = convert(amount, fromCurrency, baseCurrency);
  if (!rate || rate <= 0) {
    return { netAmount: gross, taxAmount: 0, grossAmount: gross };
  }
  const taxAmount = inclusive
    ? gross - gross / (1 + rate)
    : gross * rate;
  return {
    netAmount: inclusive ? gross - taxAmount : gross,
    taxAmount,
    grossAmount: inclusive ? gross : gross + taxAmount,
  };
}

export async function taxRuleForCountry(country?: string | null) {
  if (!country) return null;
  return db.taxRule.findUnique({ where: { country } });
}

export type JournalRow = {
  date: string;
  category: string;
  department: string | null;
  glAccount: string;
  glCode: string | null;
  amountBase: number;
  taxBase: number;
  reportId: string | null;
  tripId: string;
};

/**
 * Build journal rows for a set of expenses, applying the org's GL mapping
 * (category -> account) and per-expense base-conversion + tax math.
 */
export async function buildJournalRows(
  orgId: string,
  base: string,
  expenses: {
    id: string;
    category: string;
    amount: number;
    currency: string;
    convertedAmount?: number | null;
    taxAmount?: number | null;
    taxRate?: number | null;
    taxInclusive?: boolean;
    createdAt: Date;
    reportId: string | null;
    tripId: string;
    user?: { department?: { id?: string | null; name?: string | null; glCode?: string | null } | null } | null;
  }[]
): Promise<JournalRow[]> {
  const mappings = await db.glMapping.findMany({ where: { orgId } });
  const mapFor = (category: string, deptId?: string | null) =>
    mappings.find((m) => m.category === category && m.departmentId === deptId) ??
    mappings.find((m) => m.category === category && !m.departmentId);

  return expenses.map((e) => {
    const dept = e.user?.department;
    const mapping = mapFor(e.category, dept?.id);
    const gross = e.convertedAmount ?? convert(e.amount, e.currency, base);
    const tax =
      e.taxAmount ??
      computeTaxFields(e.amount, e.currency, base, e.taxRate, e.taxInclusive)
        .taxAmount;
    return {
      date: e.createdAt.toISOString().slice(0, 10),
      category: e.category,
      department: dept?.name ?? null,
      glAccount: mapping?.glAccount ?? "",
      glCode: dept?.glCode ?? null,
      amountBase: Math.round(gross - tax),
      taxBase: Math.round(tax),
      reportId: e.reportId,
      tripId: e.tripId,
    };
  });
}

const JOURNAL_HEADER = [
  "Date",
  "Category",
  "Department",
  "GL account",
  "GL code",
  "Amount (net, base)",
  "Tax (base)",
];

export function renderJournalCsv(rows: JournalRow[]): string {
  const lines = rows.map((r) => [
    r.date,
    r.category,
    r.department ?? "",
    r.glAccount,
    r.glCode ?? "",
    r.amountBase,
    r.taxBase,
  ]);
  return [JOURNAL_HEADER, ...lines].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

const QB_HEADER = ["Date", "Account", "Memo", "Amount", "Tax Amount", "Class/Dept"];

export function renderQuickBooksCsv(rows: JournalRow[]): string {
  const lines = rows.map((r) => [
    r.date,
    r.glAccount,
    `${r.category}${r.department ? ` · ${r.department}` : ""}`,
    r.amountBase,
    r.taxBase,
    r.department ?? "",
  ]);
  return [QB_HEADER, ...lines].map((r) => r.map(csvCell).join(",")).join("\r\n");
}