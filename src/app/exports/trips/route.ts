import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { convert } from "@/lib/fx";
import { readScope } from "@/lib/services/scope";

function csvCell(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return new NextResponse("Unauthorized", { status: 401 });

  const url = new URL(request.url);
  const includeSubOrgs = url.searchParams.get("includeSubOrgs") === "true";
  const scope = await readScope(session.orgId, includeSubOrgs);

  const org = await db.organization.findUnique({ where: { id: session.orgId } });
  const base = org?.baseCurrency ?? "USD";

  const trips = await db.trip.findMany({
    where: { orgId: { in: scope } },
    include: { requester: true, expenses: true },
    orderBy: { createdAt: "desc" },
  });

  const header = [
    "Created",
    "Purpose",
    "Traveller",
    "Route",
    "Start",
    "End",
    "Status",
    "Auto-approved",
    `Estimated (${base})`,
    `Actual (${base})`,
    "Policy flags",
  ];
  const rows = trips.map((t) => {
    const est = convert(
      t.estFlightCost + t.estHotelCost + t.estGroundCost,
      t.currency,
      base
    );
    const actual = t.expenses.reduce(
      (sum, e) => sum + convert(e.amount, e.currency, base),
      0
    );
    return [
      t.createdAt.toISOString().slice(0, 10),
      t.purpose,
      t.requester.name,
      `${t.originCity} -> ${t.destinationCity}`,
      t.startDate.toISOString().slice(0, 10),
      t.endDate.toISOString().slice(0, 10),
      t.status,
      t.autoApproved ? "yes" : "no",
      Math.round(est),
      Math.round(actual),
      t.policyFlags.replaceAll("\n", " | "),
    ];
  });

  const csv = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="trips-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
