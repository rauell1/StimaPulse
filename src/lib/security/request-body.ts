export class RequestBodyError extends Error {
  constructor(readonly status: 400 | 413, message: string) { super(message); }
}

/** Enforce bytes while streaming, including bodies with no/truncated Content-Length. */
export async function readBoundedText(request: Request, maximumBytes: number): Promise<string> {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > maximumBytes) throw new RequestBodyError(413, "Payload too large");
  const reader = request.body?.getReader();
  if (!reader) return "";
  let bytes = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maximumBytes) {
        await reader.cancel(); throw new RequestBodyError(413, "Payload too large");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return text + decoder.decode();
  } catch (error) {
    if (error instanceof RequestBodyError) throw error;
    throw new RequestBodyError(400, "Invalid request body");
  } finally { reader.releaseLock(); }
}
