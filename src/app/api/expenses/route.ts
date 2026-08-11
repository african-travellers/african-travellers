import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { handleApi, list, requireApiUser } from "@/lib/api/auth";
import { serializeExpense } from "@/lib/api/serialize";

const CATEGORIES = [
  "FLIGHT",
  "ACCOMMODATION",
  "GROUND_TRANSPORT",
  "MEALS",
  "VISA_FEES",
  "COMMUNICATION",
  "OTHER",
];

export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const { searchParams } = request.nextUrl;
  const search = searchParams.get("search")?.trim();
  const category = searchParams.get("category");

  const where: Prisma.ExpenseWhereInput = { trip: { orgId: user.orgId } };
  if (category && CATEGORIES.includes(category)) where.category = category as never;
  if (search) {
    where.OR = [
      { note: { contains: search } },
      { trip: { purpose: { contains: search }, orgId: user.orgId } },
      { user: { name: { contains: search } } },
    ];
  }

  const expenses = await db.expense.findMany({
    where,
    include: { user: true, trip: { include: { requester: true } } },
    orderBy: { createdAt: "desc" },
  });
  return list(expenses.map(serializeExpense));
});
