"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import {
  createTemplate,
  deleteTemplate,
  updateTemplate,
  ServiceError,
} from "@/lib/services/templates";

export type TemplateFormState = { error?: string } | undefined;

export async function saveTemplate(
  _prev: TemplateFormState,
  formData: FormData
): Promise<TemplateFormState> {
  const user = await requireUser();

  const templateId = String(formData.get("templateId") ?? "").trim();

  try {
    const input = {
      name: String(formData.get("name") ?? "").trim(),
      purpose: String(formData.get("purpose") ?? "").trim(),
      originCity: String(formData.get("originCity") ?? "").trim(),
      originCountry: String(formData.get("originCountry") ?? ""),
      destinationCity: String(formData.get("destinationCity") ?? "").trim(),
      destinationCountry: String(formData.get("destinationCountry") ?? ""),
      destinationTier: Number(formData.get("destinationTier") ?? 2),
      estFlightCost: Number(formData.get("estFlightCost") ?? 0),
      estHotelCost: Number(formData.get("estHotelCost") ?? 0),
      estGroundCost: Number(formData.get("estGroundCost") ?? 0),
      currency: String(formData.get("currency") ?? user.org.baseCurrency),
      defaultStartOffsetDays: Number(formData.get("defaultStartOffsetDays") ?? 5),
      defaultDurationDays: Number(formData.get("defaultDurationDays") ?? 3),
      attendanceRoles:
        String(formData.get("attendanceRoles") ?? "").trim() || null,
    };

    if (templateId) {
      await updateTemplate(user, templateId, input);
    } else {
      await createTemplate(user, input);
    }
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }

  revalidatePath("/settings/templates");
  return undefined;
}

export async function removeTemplate(formData: FormData): Promise<void> {
  const user = await requireUser();
  const templateId = String(formData.get("templateId") ?? "");
  await deleteTemplate(user, templateId);
  revalidatePath("/settings/templates");
}