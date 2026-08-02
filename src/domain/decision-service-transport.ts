import { createHash } from "node:crypto";
import type { z } from "zod";

export interface ServiceTransportOptions {
  url: string | undefined;
  token: string | undefined;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function decisionServiceInputHash(request: unknown): string {
  return createHash("sha256").update(canonicalJson(request)).digest("hex");
}

export async function callDecisionService<Request, Response>(
  request: Request,
  requestSchema: z.ZodType<Request>,
  responseSchema: z.ZodType<Response>,
  options: ServiceTransportOptions,
): Promise<Response> {
  if (!options.url) {
    return {
      status: "unavailable",
      reasonCode: "not-configured",
      message: "This decision service is not configured.",
    } as Response;
  }
  const parsedRequest = requestSchema.parse(request);
  const inputHash = decisionServiceInputHash(parsedRequest);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 8_000);
  try {
    const response = await (options.fetcher ?? fetch)(options.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-safaricharge-input-hash": inputHash,
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: JSON.stringify(parsedRequest),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) {
      return {
        status: "unavailable",
        reasonCode: "upstream-error",
        message: `Decision service returned HTTP ${response.status}.`,
      } as Response;
    }
    const parsedResponse = responseSchema.safeParse(await response.json());
    if (!parsedResponse.success) {
      return {
        status: "unavailable",
        reasonCode: "validation-failed",
        message: "Decision service returned an invalid response.",
      } as Response;
    }
    const value = parsedResponse.data as Response & {
      status: string;
      provenance?: { inputHash: string };
    };
    if (value.status === "available" && value.provenance?.inputHash !== inputHash) {
      return {
        status: "unavailable",
        reasonCode: "validation-failed",
        message: "Decision service response does not match the submitted inputs.",
      } as Response;
    }
    return parsedResponse.data;
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return {
      status: "unavailable",
      reasonCode: timedOut ? "timeout" : "upstream-error",
      message: timedOut
        ? "Decision service timed out."
        : "Decision service could not be reached.",
    } as Response;
  } finally {
    clearTimeout(timeout);
  }
}
