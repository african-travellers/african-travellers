"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export type FormState = { error?: string; success?: string } | undefined;

const LEVELS = ["GREEN", "YELLOW", "ORANGE", "RED"] as const;

export async function upsertAdvisory(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    return { error: "Only admins and travel managers can edit advisories." };
  }

  const country = String(formData.get("country") ?? "").trim().toUpperCase();
  const level = String(formData.get("level") ?? "GREEN");
  const headline = String(formData.get("headline") ?? "").trim();
  const detail = String(formData.get("detail") ?? "").trim() || null;

  if (!country || country.length !== 2) return { error: "Country must be ISO-2." };
  if (!headline) {
    return { error: "Headline is required." };
  }
  if (!LEVELS.includes(level as (typeof LEVELS)[number])) {
    return { error: "Invalid advisory level." };
  }

  await db.travelAdvisory.upsert({
    where: { country },
    update: { level: level as (typeof LEVELS)[number], headline, detail },
    create: {
      country,
      level: level as (typeof LEVELS)[number],
      headline,
      detail,
    },
  });

  revalidatePath("/policy");
  return { success: `Advisory saved for ${country}.` };
}

export async function deleteAdvisory(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    return { error: "Only admins and travel managers can edit advisories." };
  }
  const country = String(formData.get("country") ?? "");
  await db.travelAdvisory.delete({ where: { country } });
  revalidatePath("/policy");
  return { success: "Advisory removed." };
}

export async function upsertCountryHealth(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    return { error: "Only admins and travel managers can edit health data." };
  }

  const country = String(formData.get("country") ?? "").trim().toUpperCase();
  const vaccinations = String(formData.get("vaccinations") ?? "").trim() || null;
  const malariaRisk = formData.get("malariaRisk") !== "off";
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!country || country.length !== 2) return { error: "Country must be ISO-2." };

  await db.countryHealthRequirement.upsert({
    where: { country },
    update: { vaccinations, malariaRisk, notes },
    create: { country, vaccinations, malariaRisk, notes },
  });

  revalidatePath("/policy");
  return { success: `Health requirements saved for ${country}.` };
}