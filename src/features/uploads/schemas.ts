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

/**
 * The configured NVIDIA hosted endpoint is an evaluation service. Its terms do not
 * cover confidential or customer documents, so AI analysis is only permitted for
 * files whose uploader attested they are non-confidential test inputs.
 */
export const AI_DATA_USE_ATTESTATION = "non_confidential_evaluation" as const;
export const AI_NOT_PERMITTED_MESSAGE =
  "AI analysis is off for this file: it was not confirmed as a non-confidential test document, and the current AI service is an evaluation service. The file is stored securely; enter project values manually.";

export const uploadAssetSchema = z.object({
  fileName: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_MIME_TYPES),
  byteSize: z.number().positive().max(MAX_UPLOAD_SIZE),
});
