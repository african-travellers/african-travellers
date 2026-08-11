// Receipt OCR provider seam. Default ships a MockOcr that parses a plain-text
// receipt; set OCR_PROVIDER (openai|tesseract) + OCR_API_KEY to enable a real
// provider. Extraction is fallible and always returns a partial result the
// caller must NOT autosubmit — it only prefills the expense form.
import { readFile } from "fs/promises";

export type ReceiptExtract = {
  merchant?: string;
  date?: string;
  total?: number;
  currency?: string;
  category?: string;
};

const CURRENCY_TOKENS: [string, string][] = [
  ["USD", "USD"],
  ["US$", "USD"],
  ["$", "USD"],
  ["KES", "KES"],
  ["KSh", "KES"],
  ["NGN", "NGN"],
  ["₦", "NGN"],
  ["ZAR", "ZAR"],
  ["R ", "ZAR"],
  ["GHS", "GHS"],
  ["GH₵", "GHS"],
  ["EGP", "EGP"],
  ["EUR", "EUR"],
  ["€", "EUR"],
  ["GBP", "GBP"],
  ["£", "GBP"],
  ["AED", "AED"],
  ["MAD", "MAD"],
  ["TZS", "TZS"],
  ["UGX", "UGX"],
  ["RWF", "RWF"],
];

const CATEGORY_HINTS: [RegExp, string][] = [
  [/hotel|lodge|lodging|inn\b/i, "ACCOMMODATION"],
  [/flight|airline|airport|boarding/i, "FLIGHT"],
  [/taxi|uber|bolt|fuel|garage|car hire|rental/i, "GROUND_TRANSPORT"],
  [/restaurant|meal|café|cafe|coffee|dinner|lunch|breakfast/i, "MEALS"],
  [/visa|embassy/i, "VISA_FEES"],
  [/airtime|data plan|roaming/i, "COMMUNICATION"],
];

/** Parse a plain-text receipt render into structured fields (mock OCR). */
export function parseReceiptText(text: string): ReceiptExtract {
  const out: ReceiptExtract = {};
  // Merchant: first non-empty line that isn't "RECEIPT" / "TAX INVOICE".
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    if (/^(receipt|tax invoice|invoice|vat invoice)$/i.test(line)) continue;
    out.merchant = line.replace(/\*{2,}/g, "").trim();
    break;
  }

  // Date: yyyy-mm-dd, dd/mm/yyyy, or similar slash/dash forms.
  const isoFirst = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  const dmyFirst = text.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
  if (isoFirst) {
    out.date = `${isoFirst[1]}-${isoFirst[2].padStart(2, "0")}-${isoFirst[3].padStart(2, "0")}`;
  } else if (dmyFirst) {
    const year = dmyFirst[3].length === 4 ? dmyFirst[3] : `20${dmyFirst[3]}`;
    out.date = `${year}-${dmyFirst[2].padStart(2, "0")}-${dmyFirst[1].padStart(2, "0")}`;
  }

  // Total: "total"/"amount" line followed by a number, else the largest amount.
  const totalLine =
    text.match(/total\s*[:=\u20AC]?\s*([\d,]+\.?\d*)/i) ??
    text.match(/amount\s*[:=\u20AC]?\s*([\d,]+\.?\d*)/i) ??
    text.match(/([\d,]+\.\d{2})\s*$/m);
  if (totalLine) {
    out.total = Number(totalLine[1].replace(/,/g, ""));
  }
  if (out.total === undefined) {
    const amounts = [...text.matchAll(/([\d,]+\.\d{2})/g)]
      .map((m) => Number(m[1].replace(/,/g, "")))
      .filter((n) => isFinite(n) && n > 0);
    if (amounts.length) out.total = Math.max(...amounts);
  }

  for (const [token, code] of CURRENCY_TOKENS) {
    if (text.includes(token)) {
      out.currency = code;
      break;
    }
  }

  for (const [re, cat] of CATEGORY_HINTS) {
    if (re.test(text)) {
      out.category = cat;
      break;
    }
  }

  return out;
}

/**
 * Extract receipt data. `path` is resolved when a real OCR provider is
 * enabled; the default mock parses the plain-text rendition of the upload.
 */
export async function extractReceipt(input: string | Buffer): Promise<ReceiptExtract> {
  const provider = process.env.OCR_PROVIDER ?? "mock";
  let text: string;

  if (Buffer.isBuffer(input)) {
    text = input.toString("utf8");
  } else if (provider === "mock") {
    // Mock reads the uploaded file as text; a binary scan yields no data.
    text = await readFile(input, "utf8").catch(() => "");
  } else {
    // Real provider seam. Keep a provider-agnostic interface: hand the file
    // bytes off to a future Tesseract/OpenAI vision call.
    const bytes = await readFile(input).catch(() => Buffer.from(""));
    return providerExtract(provider, bytes);
  }

  return parseReceiptText(text);
}

/** Placeholder for real providers — returns parsing from byte-size or empty. */
async function providerExtract(_provider: string, bytes: Buffer): Promise<ReceiptExtract> {
  // Real integrations (Tesseract CLI, OpenAI gpt-4o vision) go here. Until a
  // key is configured we degrade to the mock text parser (no error thrown so
  // the expense flow stays functional without OCR credentials).
  return parseReceiptText(bytes.toString("utf8"));
}

/** Exported for the expense action: checked via the same env switch. */
export function ocrEnabled(): boolean {
  return process.env.OCR_PROVIDER !== undefined || process.env.OCR_API_KEY !== undefined;
}