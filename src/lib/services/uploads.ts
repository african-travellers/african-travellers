// Local file storage for receipts and org logos (public/uploads).
// Production: swap for S3/Azure Blob behind the same saveUpload() interface.
import { mkdir, writeFile } from "fs/promises";
import { randomBytes } from "crypto";
import path from "path";
import { ServiceError } from "./trips";

const ALLOWED = new Map([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/webp", ".webp"],
  ["image/svg+xml", ".svg"],
  ["application/pdf", ".pdf"],
]);
const MAX_BYTES = 5 * 1024 * 1024;

/** Saves the file and returns its public URL path (e.g. /uploads/ab12cd.png). */
export async function saveUpload(file: File, kind: "receipt" | "logo" | "document") {
  if (!ALLOWED.has(file.type)) {
    throw new ServiceError("Only PNG, JPEG, WebP, SVG or PDF files are allowed.");
  }
  if (file.size > MAX_BYTES) {
    throw new ServiceError("File is too large (max 5 MB).");
  }
  const ext = ALLOWED.get(file.type)!;
  const name = `${kind}-${randomBytes(8).toString("hex")}${ext}`;
  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${name}`;
}
