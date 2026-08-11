"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { saveUpload } from "@/lib/services/uploads";

export type FormState = { error?: string; success?: string } | undefined;

export const DOCUMENT_TYPES = [
  "PASSPORT",
  "VISA",
  "VACCINATION",
  "PERMIT",
  "OTHER",
] as const;

export async function upsertDocument(
  prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const targetUserId = String(formData.get("userId") ?? user.id);
  const type = String(formData.get("type") ?? "OTHER");
  const documentCountry = String(formData.get("documentCountry") ?? "").trim().toUpperCase() || null;
  const documentNumber = String(formData.get("documentNumber") ?? "").trim() || null;
  const issueDateRaw = String(formData.get("issueDate") ?? "");
  const expiryDateRaw = String(formData.get("expiryDate") ?? "");
  const issueDate = issueDateRaw ? new Date(issueDateRaw) : null;
  const expiryDate = expiryDateRaw ? new Date(expiryDateRaw) : null;
  const file = formData.get("file");

  if (!DOCUMENT_TYPES.includes(type as (typeof DOCUMENT_TYPES)[number])) {
    return { error: "Invalid document type." };
  }

  // Travellers may only manage their own documents unless admin/travel manager.
  if (
    targetUserId !== user.id &&
    !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
  ) {
    return { error: "You can only manage your own documents." };
  }

  let issuePath: string | null = null;
  if (file instanceof File && file.size > 0) {
    try {
      issuePath = await saveUpload(file, "document");
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Upload failed." };
    }
  }

  const data = {
    type,
    documentCountry,
    documentNumber,
    issueDate,
    expiryDate,
    issuePath,
  };

  if (id) {
    const existing = await db.travelDocument.findFirst({
      where: { id, orgId: user.orgId, userId: targetUserId },
    });
    if (!existing) return { error: "Document not found." };
    await db.travelDocument.update({
      where: { id },
      data: { ...data, issuePath: data.issuePath ?? existing.issuePath },
    });
  } else {
    await db.travelDocument.create({
      data: { orgId: user.orgId, userId: targetUserId, ...data },
    });
  }

  revalidatePath(`/team/${targetUserId}`);
  revalidatePath(`/visa-guide`);
  revalidatePath(`/trips`);
  return { success: "Document saved." };
}

export async function deleteDocument(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const doc = await db.travelDocument.findFirst({
    where: { id, orgId: user.orgId },
  });
  if (!doc) return;
  if (doc.userId !== user.id && !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    return;
  }
  await db.travelDocument.delete({ where: { id } });
  revalidatePath(`/team/${doc.userId}`);
  revalidatePath(`/visa-guide`);
}