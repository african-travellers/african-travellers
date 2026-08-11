// Bulk member import: parse a CSV of new travellers, validate each row, and
// create users (+ auto-created departments and invite tokens). Per-row errors
// are collected and returned so the UI can correct them; a BULK_IMPORT audit
// entry and a MEMBER_IMPORTED entry per success are written.
//
// Columns (in order):
// name,email,role,grade,payoutMethod,payoutPhone,department,managerEmail,
// passportCountry,passportExpiry
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { audit } from "./audit";
import { sendInviteEmail } from "./tokens";
import { ServiceError } from "./trips";
import { PAYOUT_METHODS, ROLES } from "./team";

export const IMPORT_COLUMNS = [
  "name",
  "email",
  "role",
  "grade",
  "payoutMethod",
  "payoutPhone",
  "department",
  "managerEmail",
  "passportCountry",
  "passportExpiry",
] as const;

export type ImportRow = Record<(typeof IMPORT_COLUMNS)[number], string>;

export type ImportResult = {
  created: number;
  invited: number;
  errors: { row: number; email: string; error: string }[];
};

/**
 * Minimal RFC-4180-ish parser: handles quoted fields, doubled quotes and
 * CRLF. Returns rows as arrays of cells.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const pushCell = () => {
    row.push(cell);
    cell = "";
  };
  const pushRow = () => {
    pushCell();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      pushCell();
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      if (cell.length > 0 || row.length > 0) pushRow();
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) pushRow();
  return rows;
}

function parseDate(v: string): Date | null {
  const t = v.trim();
  if (!t) return null;
  const d = new Date(t);
  return isNaN(d.getTime()) ? null : d;
}

export function templateImportCsv(): string {
  const header = IMPORT_COLUMNS.join(",");
  const sample =
    "Grace Wanjiku,grace@example.com,TRAVELLER,Analyst,MPESA,+254722000111,Finance,kira@example.com,KE,2030-01-15";
  return `${header}\n${sample}\n`;
}

/**
 * Import users from a CSV string. Returns a per-row result. Never partially
 * throws: rows with validation problems become `errors`. Duplicate emails
 * (existing or within the file) are flagged, not inserted.
 */
export async function importMembersCsv(
  orgId: string,
  actor: { id: string; name: string },
  csv: string
): Promise<ImportResult> {
  const result: ImportResult = { created: 0, invited: 0, errors: [] };
  const org = await db.organization.findUnique({ where: { id: orgId } });
  if (!org) throw new ServiceError("Organization not found.");

  const rows = parseCsv(csv);
  if (rows.length < 2) {
    throw new ServiceError("CSV must have a header row and at least one data row.");
  }

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const deptByEmail = new Map<string, string>();

  // Resolve managers and departments up-front to avoid per-row lookups.
  const [allUsers, deptRows] = await Promise.all([
    db.user.findMany({
      where: { orgId, isActive: true },
      select: { id: true, email: true, name: true },
    }),
    db.department.findMany({ where: { orgId }, select: { id: true, name: true } }),
  ]);
  const existingEmails = new Set(allUsers.map((u) => u.email.toLowerCase()));
  const idByEmail = new Map(allUsers.map((u) => [u.email.toLowerCase(), u.id]));
  const deptByName = new Map(deptRows.map((d) => [d.name.toLowerCase(), d.id]));

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
    const record: ImportRow = {} as ImportRow;
    IMPORT_COLUMNS.forEach((col, idx) => {
      record[col] = (cells[idx] ?? "").trim();
    });

    const name = record.name;
    const email = record.email.toLowerCase();
    const errorAt = i + 1;

    const fail = (error: string) =>
      result.errors.push({ row: errorAt, email, error });

    if (!name) {
      fail("Name required.");
      continue;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      fail("Invalid email.");
      continue;
    }
    if (existingEmails.has(email)) {
      fail("Duplicate email (already a member).");
      continue;
    }
    existingEmails.add(email); // also catches intra-file duplicates

    const role = (record.role || "TRAVELLER").toUpperCase();
    if (!ROLES.includes(role as (typeof ROLES)[number])) {
      fail(`Invalid role "${record.role}". Allowed: ${ROLES.join(", ")}.`);
      continue;
    }
    const payoutMethod = (record.payoutMethod || "BANK_TRANSFER").toUpperCase();
    if (!PAYOUT_METHODS.includes(payoutMethod as (typeof PAYOUT_METHODS)[number])) {
      fail(`Invalid payout method "${record.payoutMethod}".`);
      continue;
    }
    const passportExpiry = parseDate(record.passportExpiry);
    if (record.passportExpiry.trim() && !passportExpiry) {
      fail("Invalid passport expiry date.");
      continue;
    }

    // Department auto-create.
    let departmentId: string | null = null;
    if (record.department) {
      const key = record.department.toLowerCase();
      let depId = deptByName.get(key);
      if (!depId) {
        depId = (
          await db.department.create({
            data: { orgId, name: record.department },
          })
        ).id;
        deptByName.set(key, depId);
      }
      departmentId = depId;
    }

    // Manager resolution by email (manager must already be a member).
    let managerId: string | null = null;
    if (record.managerEmail) {
      managerId = idByEmail.get(record.managerEmail.toLowerCase()) ?? null;
    }

    try {
      const password = randomBytes(24).toString("hex");
      const user = await db.user.create({
        data: {
          orgId,
          name,
          email,
          passwordHash: await bcrypt.hash(password, 10),
          role: role as (typeof ROLES)[number],
          grade: record.grade || null,
          payoutMethod: payoutMethod as (typeof PAYOUT_METHODS)[number],
          payoutPhone: record.payoutPhone || null,
          passportExpiry,
          passportCountry: record.passportCountry || null,
          departmentId: departmentId ?? null,
          managerId,
        },
      });
      result.created++;
      audit(
        orgId,
        actor,
        "MEMBER_IMPORTED",
        `${user.name} <${user.email}> as ${user.role}`
      );
      await sendInviteEmail(orgId, org.name, user.email, actor.name, user.id);
      result.invited++;
    } catch (e) {
      fail(e instanceof Error ? e.message : "Failed to create user.");
    }
  }

  audit(
    orgId,
    actor,
    "BULK_IMPORT",
    `CSV import: ${result.created} created, ${result.invited} invited, ${result.errors.length} errors`
  );
  return result;
}