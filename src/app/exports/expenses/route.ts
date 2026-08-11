import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { convert } from "@/lib/fx";
import { csvCell } from "@/lib/services/csv";
import {
  buildJournalRows,
  renderJournalCsv,
  renderQuickBooksCsv,
} from "@/lib/services/accounting";

// Accounting exports — session-cookie authenticated (web UI).
// Format: ?format=recon (default, finance reconciliation) | journal | quickbooks
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return new NextResponse("Unauthorized", { status: 401 });

  const org = await db.organization.findUnique({ where: { id: session.orgId } });
  const base = org?.baseCurrency ?? "USD";

  const expenses = await db.expense.findMany({
    where: { trip: { orgId: session.orgId } },
    include: { trip: true, user: { include: { department: true } } },
    orderBy: { createdAt: "desc" },
  });

  const format = req.nextUrl.searchParams.get("format") ?? "recon";

  if (["journal", "quickbooks"].includes(format)) {
    const rows = await buildJournalRows(
      session.orgId,
      base,
      expenses.map((e) => ({
        id: e.id,
        category: e.category,
        amount: e.amount,
        currency: e.currency,
        convertedAmount: e.convertedAmount,
        taxAmount: e.taxAmount,
        taxRate: e.taxRate,
        taxInclusive: e.taxInclusive,
        createdAt: e.createdAt,
        reportId: e.reportId,
        tripId: e.tripId,
        user: e.user
          ? {
              department: e.user.department
                ? {
                    id: e.user.department.id,
                    name: e.user.department.name,
                    glCode: e.user.department.glCode,
                  }
                : null,
            }
          : null,
      }))
    );
    const csv =
      format === "quickbooks"
        ? renderQuickBooksCsv(rows)
        : renderJournalCsv(rows);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${format}-export-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      },
    });
  }

  // Legacy approx GL mapping: department GL code.
  const header = [
    "Date",
    "Trip",
    "Destination",
    "Traveller",
    "Category",
    "Amount",
    "Currency",
    `Amount (${base})`,
    "Department",
    "GL code",
    "Note",
    "Receipt",
  ];
  const rows = expenses.map((e) => [
    e.createdAt.toISOString().slice(0, 10),
    e.trip.purpose,
    `${e.trip.destinationCity}, ${e.trip.destinationCountry}`,
    e.user.name,
    e.category,
    e.amount,
    e.currency,
    Math.round(e.convertedAmount ?? convert(e.amount, e.currency, base)),
    e.user.department?.name ?? "",
    e.user.department?.glCode ?? "",
    e.note ?? "",
    e.receiptPath ?? "",
  ]);

  const csv = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="expenses-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}