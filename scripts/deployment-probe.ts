export function isExpectedDeployment(body: unknown, expectedSha: string): boolean {
  if (!/^[a-f0-9]{40}$/i.test(expectedSha) || !body || typeof body !== "object") return false;
  const value = body as { status?: unknown; commit?: unknown };
  return value.status === "ok" && typeof value.commit === "string" && value.commit.toLowerCase() === expectedSha.toLowerCase();
}
