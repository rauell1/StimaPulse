const budgetNames = ["AI_INPUT_MICROUSD_PER_MILLION_TOKENS", "AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS", "AI_DAILY_BUDGET_MICROUSD"] as const;

/** Admin-only configuration check; does not make a provider request. */
export function assistantBudgetHealth(source: Record<string, string | undefined> = process.env) {
  const missing = budgetNames.filter(name => !source[name]?.trim());
  const invalid = budgetNames.filter(name => {
    if (!source[name]?.trim()) return false;
    const value = Number(source[name]);
    return !Number.isSafeInteger(value) || value < 1 || value > 1_000_000_000;
  });
  return {
    name: "AI usage budget",
    status: missing.length || invalid.length ? "error" : "configured",
    details: missing.length || invalid.length
      ? `Chat is blocked. ${missing.length ? `Missing: ${missing.join(", ")}. ` : ""}${invalid.length ? `Invalid: ${invalid.join(", ")}. ` : ""}Set positive integer values in Vercel and redeploy.`
      : "Usage prices and daily budget are configured. This does not verify provider access or remaining allowance.",
  };
}
