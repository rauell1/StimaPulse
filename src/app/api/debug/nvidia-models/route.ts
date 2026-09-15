import { getWorkspaceContext } from "@/features/workspace/queries";
import { parseKeys } from "@/lib/ai/nvidia";
import { serverEnv } from "@/lib/config/env";

export const runtime = "nodejs";

/**
 * TEMPORARY diagnostic route: lists NVIDIA's currently live model ids using
 * the real configured NVIDIA_API_KEY, so the pinned model ids in
 * src/lib/ai/models.ts can be corrected against ground truth rather than
 * guessed. Requires a workspace session. Remove after use.
 */
export async function GET(): Promise<Response> {
  const context = await getWorkspaceContext();
  if (!context?.organization) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const keys = parseKeys(serverEnv().NVIDIA_API_KEY);
  if (keys.length === 0) return Response.json({ error: "No NVIDIA_API_KEY configured" }, { status: 500 });

  const response = await fetch("https://integrate.api.nvidia.com/v1/models", {
    headers: { authorization: `Bearer ${keys[0]}` },
  });
  const body = await response.text();
  return new Response(body, {
    status: response.status,
    headers: { "content-type": "application/json" },
  });
}
