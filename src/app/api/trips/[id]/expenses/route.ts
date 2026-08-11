import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, list, requireApiUser } from "@/lib/api/auth";
import { serializeExpense } from "@/lib/api/serialize";

type Ctx = { params: Promise<{ id: string }> };

const CATEGORIES = [
  "FLIGHT",
  "ACCOMMODATION",
  "GROUND_TRANSPORT",
  "MEALS",
  "VISA_FEES",
  "COMMUNICATION",
  "OTHER",
] as const;

async function findTrip(orgId: string, id: string) {
  const trip = await db.trip.findFirst({ where: { id, orgId } });
  if (!trip) throw new ApiError(404, "Trip not found.", "NOT_FOUND");
  return trip;
}

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  await findTrip(user.orgId, id);

  const expenses = await db.expense.findMany({
    where: { tripId: id },
    include: { user: true },
    orderBy: { createdAt: "desc" },
  });
  return list(expenses.map(serializeExpense));
});

export const POST = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const trip = await findTrip(user.orgId, id);

  if (
    trip.requesterId !== user.id &&
    !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
  ) {
    throw new ApiError(403, "You can only log expenses on your own trips.", "FORBIDDEN");
  }

  const body = await request.json().catch(() => ({}));
  const category = String(body.category ?? "");
  const amount = Number(body.amount ?? 0);
  const currency = String(body.currency ?? user.org.baseCurrency);
  const note = String(body.note ?? "").trim() || null;

  if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
    throw new ApiError(400, "Invalid category.");
  }
  if (isNaN(amount) || amount <= 0) {
    throw new ApiError(400, "Amount must be a positive number.");
  }

  const expense = await db.expense.create({
    data: {
      tripId: id,
      userId: user.id,
      category: category as (typeof CATEGORIES)[number],
      amount,
      currency,
      note,
    },
    include: { user: true },
  });
  return json(serializeExpense(expense), { status: 201 });
});
