import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";

function icsDate(d: Date) {
  return d.toISOString().replaceAll(/[-:]/g, "").split(".")[0] + "Z";
}
function icsDay(d: Date) {
  return d.toISOString().slice(0, 10).replaceAll("-", "");
}

// Calendar export (.ics) — add the trip to Outlook/Google/Apple Calendar.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return new NextResponse("Unauthorized", { status: 401 });

  const { id } = await params;
  const trip = await db.trip.findFirst({
    where: { id, orgId: session.orgId },
    include: { requester: true, bookings: { where: { status: "BOOKED" } } },
  });
  if (!trip) return new NextResponse("Not found", { status: 404 });

  const end = new Date(trip.endDate.getTime() + 24 * 60 * 60 * 1000); // DTEND exclusive
  const description = [
    `Traveller: ${trip.requester.name}`,
    trip.emergencyContact ? `Emergency contact: ${trip.emergencyContact}` : null,
    ...trip.bookings.map((b) => `${b.kind}: ${b.summary}`),
  ]
    .filter(Boolean)
    .join("\\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//African Travellers//Trip//EN",
    "BEGIN:VEVENT",
    `UID:trip-${trip.id}@africantravellers`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART;VALUE=DATE:${icsDay(trip.startDate)}`,
    `DTEND;VALUE=DATE:${icsDay(end)}`,
    `SUMMARY:${trip.purpose} (${trip.originCity} → ${trip.destinationCity})`,
    `LOCATION:${trip.destinationCity}`,
    `DESCRIPTION:${description}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="trip-${trip.destinationCity.toLowerCase()}.ics"`,
    },
  });
}
