// Trip templates: reusable trip blueprints owned by an org. Admin/TravelManager
// CRUD plus "start trip from template", which pre-fills a new request.
import type { TripTemplate } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "./audit";

export class ServiceError extends Error {}

export type TemplateInput = {
  name: string;
  purpose: string;
  originCity: string;
  originCountry: string;
  destinationCity: string;
  destinationCountry: string;
  destinationTier: number;
  estFlightCost: number;
  estHotelCost: number;
  estGroundCost: number;
  currency: string;
  defaultStartOffsetDays: number;
  defaultDurationDays: number;
  attendanceRoles?: string | null;
};

function validateInput(input: TemplateInput) {
  if (!input.name.trim()) throw new ServiceError("Template name is required.");
  if (!input.originCity.trim()) throw new ServiceError("Origin city is required.");
  if (!input.destinationCity.trim())
    throw new ServiceError("Destination city is required.");
  if (!input.currency.trim()) throw new ServiceError("Currency is required.");
  if (input.defaultStartOffsetDays < 0)
    throw new ServiceError("Start offset days cannot be negative.");
  if (input.defaultDurationDays < 1)
    throw new ServiceError("Duration must be at least 1 day.");
}

export async function listTemplates(orgId: string) {
  return db.tripTemplate.findMany({
    where: { orgId },
    include: { creator: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
}

export async function createTemplate(
  actor: { orgId: string; id: string; name: string },
  input: TemplateInput
) {
  const { orgId, id: creatorId, name: actorName } = actor;
  validateInput(input);
  const existing = await db.tripTemplate.findFirst({
    where: { orgId, name: input.name.trim() },
  });
  if (existing)
    throw new ServiceError("A template with this name already exists.");

  const template = await db.tripTemplate.create({
    data: {
      orgId,
      name: input.name.trim(),
      purpose: input.purpose.trim(),
      originCity: input.originCity.trim(),
      originCountry: input.originCountry,
      destinationCity: input.destinationCity.trim(),
      destinationCountry: input.destinationCountry,
      destinationTier: input.destinationTier,
      estFlightCost: input.estFlightCost,
      estHotelCost: input.estHotelCost,
      estGroundCost: input.estGroundCost,
      currency: input.currency,
      defaultStartOffsetDays: input.defaultStartOffsetDays,
      defaultDurationDays: input.defaultDurationDays,
      attendanceRoles: input.attendanceRoles?.trim() || null,
      creatorId,
    },
  });
await audit(orgId, { id: creatorId, name: actorName }, "TEMPLATE_CREATED",
    JSON.stringify({ templateId: template.id, name: template.name })
  );
  return template;
}

export async function updateTemplate(
  actor: { orgId: string; id: string; name: string },
  templateId: string,
  input: TemplateInput
) {
  const { orgId, id: actorId, name: actorName } = actor;
  validateInput(input);
  const existing = await db.tripTemplate.findFirst({
    where: { id: templateId, orgId },
  });
  if (!existing) throw new ServiceError("Template not found in this org.");

  const dup = await db.tripTemplate.findFirst({
    where: { orgId, name: input.name.trim(), id: { not: templateId } },
  });
  if (dup) throw new ServiceError("A template with this name already exists.");

  const template = await db.tripTemplate.update({
    where: { id: templateId },
    data: {
      name: input.name.trim(),
      purpose: input.purpose.trim(),
      originCity: input.originCity.trim(),
      originCountry: input.originCountry,
      destinationCity: input.destinationCity.trim(),
      destinationCountry: input.destinationCountry,
      destinationTier: input.destinationTier,
      estFlightCost: input.estFlightCost,
      estHotelCost: input.estHotelCost,
      estGroundCost: input.estGroundCost,
      currency: input.currency,
      defaultStartOffsetDays: input.defaultStartOffsetDays,
      defaultDurationDays: input.defaultDurationDays,
      attendanceRoles: input.attendanceRoles?.trim() || null,
    },
  });
await audit(orgId, { id: actorId, name: actorName }, "TEMPLATE_UPDATED",
    JSON.stringify({ templateId: template.id, name: template.name })
  );
  return template;
}

export async function deleteTemplate(
  actor: { orgId: string; id: string; name: string },
  templateId: string
) {
  const { orgId, id: actorId, name: actorName } = actor;
  const existing = await db.tripTemplate.findFirst({
    where: { id: templateId, orgId },
  });
  if (!existing) throw new ServiceError("Template not found in this org.");
  await db.tripTemplate.delete({ where: { id: templateId } });
await audit(orgId, { id: actorId, name: actorName }, "TEMPLATE_DELETED",
    JSON.stringify({ templateId, name: existing.name })
  );
}

/**
 * Resolve a template into a pre-filled trip request draft.
 * `startFrom` defaults to `defaultStartOffsetDays` working days after approval;
 * a `from` date (normally "now") lets a caller compute an explicit start.
 */
export function prefilledRequest(template: TripTemplate, from?: Date) {
  const base = from ?? new Date();
  let start = base;
  let offset = template.defaultStartOffsetDays;
  // Walk forward skipping weekends.
  while (offset > 0) {
    start = new Date(start.getTime() + 86400_000);
    const dow = start.getDay();
    if (dow !== 0 && dow !== 6) offset--;
  }
  const end = new Date(
    start.getTime() + (template.defaultDurationDays - 1) * 86400_000
  );
  return {
    name: template.name,
    purpose: template.purpose,
    originCity: template.originCity,
    originCountry: template.originCountry,
    destinationCity: template.destinationCity,
    destinationCountry: template.destinationCountry,
    destinationTier: template.destinationTier,
    estFlightCost: template.estFlightCost,
    estHotelCost: template.estHotelCost,
    estGroundCost: template.estGroundCost,
    currency: template.currency,
    startDate: start,
    endDate: end,
  };
}
