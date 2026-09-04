import { z } from "zod";

export const MAX_UPLOAD_SIZE = 20 * 1024 * 1024; // 20 MB

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // xlsx
  "application/vnd.ms-excel", // xls
  "application/msword", // doc
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // docx
  "image/jpeg",
  "image/png",
  "text/csv",
] as const;

export const uploadAssetSchema = z.object({
  fileName: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_MIME_TYPES),
  byteSize: z.number().positive().max(MAX_UPLOAD_SIZE),
});
