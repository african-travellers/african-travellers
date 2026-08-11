import { templateImportCsv } from "@/lib/services/import";

export function GET() {
  return new Response(templateImportCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="member-import-template.csv"',
    },
  });
}