// Append-only audit trail. Fire-and-forget: auditing must never break the
// action it records.
import { db } from "@/lib/db";

export function audit(
  orgId: string,
  actor: { id?: string; name: string },
  action: string,
  detail: string
) {
  db.auditLog
    .create({
      data: {
        orgId,
        actorId: actor.id ?? null,
        actorName: actor.name,
        action,
        detail,
      },
    })
    .catch(() => {});
}
