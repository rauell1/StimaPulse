/** The chat transport exposes non-2xx JSON as an Error.message string. */
export function assistantErrorText(message: string): string {
  try {
    const body: unknown = JSON.parse(message);
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string") return body.error;
  } catch { /* Streaming errors already contain plain text. */ }
  return message || "The assistant could not respond. Please try again.";
}
