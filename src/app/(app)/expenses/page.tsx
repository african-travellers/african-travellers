import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { convert } from "@/lib/fx";
import { money, dateShort } from "@/lib/format";
import { PageHeader, Card, EmptyState, StatCard, btnSecondary } from "@/components/ui";

export default async function ExpensesPage() {
  const user = await requireUser();
  const base = user.org.baseCurrency;
  const isManager = ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);

  const expenses = await db.expense.findMany({
    where: isManager ? { trip: { orgId: user.orgId } } : { userId: user.id },
    include: { trip: true, user: true },
    orderBy: { createdAt: "desc" },
  });

  const total = expenses.reduce(
    (sum, e) => sum + convert(e.amount, e.currency, base),
    0
  );

  const byCategory = new Map<string, number>();
  for (const e of expenses) {
    byCategory.set(
      e.category,
      (byCategory.get(e.category) ?? 0) + convert(e.amount, e.currency, base)
    );
  }
  const categories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(...categories.map(([, v]) => v), 1);

  return (
    <>
      <PageHeader
        title="Expenses"
        subtitle={
          isManager ? "All expenses across the organization" : "Your logged expenses"
        }
        action={
          isManager ? (
            <a href="/exports/expenses" className={btnSecondary}>
              Export CSV
            </a>
          ) : undefined
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4">
        <StatCard label="Total logged" value={money(total, base)} />
        <StatCard label="Entries" value={String(expenses.length)} />
      </div>

      {categories.length > 0 && (
        <Card className="mb-6">
          <h2 className="mb-4 text-sm font-semibold text-stone-700">
            Spend by category ({base})
          </h2>
          <ul className="space-y-2.5">
            {categories.map(([cat, amount]) => (
              <li key={cat}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{cat.replaceAll("_", " ")}</span>
                  <span className="font-medium">{money(amount, base)}</span>
                </div>
                <div className="h-2 rounded-full bg-stone-100">
                  <div
                    className="h-2 rounded-full bg-brand-500"
                    style={{ width: `${(amount / maxCat) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {expenses.length === 0 ? (
        <EmptyState
          title="No expenses yet"
          hint="Log expenses from an approved trip's page."
        />
      ) : (
        <Card className="!p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase">
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-5 py-3 font-medium">Trip</th>
                <th className="px-5 py-3 font-medium">Category</th>
                {isManager && <th className="px-5 py-3 font-medium">Who</th>}
                <th className="px-5 py-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {expenses.map((e) => (
                <tr key={e.id} className="hover:bg-stone-50">
                  <td className="px-5 py-3 text-stone-500">
                    {dateShort(e.createdAt)}
                  </td>
                  <td className="px-5 py-3">
                    <Link
                      href={`/trips/${e.tripId}`}
                      className="text-brand-700 hover:underline"
                    >
                      {e.trip.originCity} → {e.trip.destinationCity}
                    </Link>
                  </td>
                  <td className="px-5 py-3">{e.category.replaceAll("_", " ")}</td>
                  {isManager && <td className="px-5 py-3">{e.user.name}</td>}
                  <td className="px-5 py-3 text-right">
                    <span className="font-medium">{money(e.amount, e.currency)}</span>
                    {e.currency !== base && (
                      <span className="block text-xs text-stone-400">
                        ≈ {money(convert(e.amount, e.currency, base), base)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
