// Virtual corporate spend cards. The CardProvider seam is the extension point
// for a live issuer (KE/UAE/UK fintech); the STUB provider records locally only.
import { db } from "@/lib/db";

export interface CardProvider {
  issue(opts: { spendLimit?: number | null }): Promise<{ externalId: string; last4: string }>;
  setStatus(card: { externalId: string | null }, status: "ACTIVE" | "FROZEN"): Promise<void>;
}

class StubCardProvider implements CardProvider {
  async issue(opts: { spendLimit?: number | null }): Promise<{ externalId: string; last4: string }> {
    // Deterministic stub PAN suffix; no real card network touched.
    const externalId = `STUB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const last4 = `${1000 + Math.floor(Math.random() * 9000)}`;
    return { externalId, last4 };
  }
  async setStatus(card: { externalId: string | null }): Promise<void> {
    if (!card.externalId) throw new Error("Card has no provider id.");
  }
}

const PROVIDERS: Record<string, CardProvider> = {
  STUB: new StubCardProvider(),
};

export type CardStatus = "ACTIVE" | "FROZEN" | "CLOSED" | "PENDING";

export async function issueCard(
  orgId: string,
  userId: string,
  opts: { provider?: string; spendLimit?: number | null; expiresAt?: Date | null }
) {
  const orgUser = await db.user.findFirst({ where: { id: userId, orgId } });
  if (!orgUser) throw new Error("Traveller not found in this organisation.");
  const provider = opts.provider ?? "STUB";
  const impl = PROVIDERS[provider];
  if (!impl) throw new Error(`Unknown card provider: ${provider}`);

  const stub = await impl.issue({ spendLimit: opts.spendLimit });
  const card = await db.virtualCard.create({
    data: {
      orgId,
      userId,
      provider,
      externalId: stub.externalId,
      last4: stub.last4,
      status: "ACTIVE",
      spendLimit: opts.spendLimit ?? null,
      expiresAt: opts.expiresAt ?? null,
    },
  });

  // Register on the issuer (idempotent no-op for STUB).
  await impl.setStatus({ externalId: card.externalId }, "ACTIVE");
  return card;
}

export async function setCardStatus(
  orgId: string,
  cardId: string,
  status: Exclude<CardStatus, "PENDING">
) {
  const card = await db.virtualCard.findFirst({ where: { id: cardId, orgId } });
  if (!card) throw new Error("Card not found.");
  if (card.status === "CLOSED") throw new Error("A closed card cannot change status.");
  const impl = PROVIDERS[card.provider] ?? PROVIDERS.STUB;
  if (status === "ACTIVE" || status === "FROZEN") {
    await impl.setStatus({ externalId: card.externalId }, status);
  }
  return db.virtualCard.update({ where: { id: cardId }, data: { status } });
}

export async function closeCard(orgId: string, cardId: string) {
  const card = await db.virtualCard.findFirst({ where: { id: cardId, orgId } });
  if (!card) throw new Error("Card not found.");
  return db.virtualCard.update({ where: { id: cardId }, data: { status: "CLOSED" } });
}