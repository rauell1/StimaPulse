// Run explicitly on a trusted machine with the same settings as the deployment.
// This makes one small provider request and can consume quota. Never prints secrets.
const requiredBudget = ["AI_INPUT_MICROUSD_PER_MILLION_TOKENS", "AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS", "AI_DAILY_BUDGET_MICROUSD"];
const free = process.env.AI_BILLING_MODE === "nvidia-free";
const modeInvalid = process.env.AI_BILLING_MODE && !["metered", "nvidia-free"].includes(process.env.AI_BILLING_MODE);
const limit = Number(process.env.AI_DAILY_REQUEST_LIMIT || "100");
const problems = free ? ((!Number.isSafeInteger(limit) || limit < 1 || limit > 10000) ? ["AI_DAILY_REQUEST_LIMIT"] : []) : requiredBudget.filter(name => !Number.isSafeInteger(Number(process.env[name])) || Number(process.env[name]) < 1 || Number(process.env[name]) > 1_000_000_000);
if (problems.length || modeInvalid) {
  console.error(`Chat is blocked before contacting NVIDIA. Check AI_BILLING_MODE and integer limits: ${problems.join(", ")}`);
  process.exitCode = 1;
} else {
  const keys = raw => (raw ?? "").split(/[\n,;\s]+/).map(key => key.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  const heavy = process.argv.includes("--heavy");
  // Same order as tierKeys() in src/lib/ai/nvidia.ts: NVIDIA_API_KEY1 (heavy)
  // and NVIDIA_API_KEY2 (light), then the older names, each tier falling back
  // to the other.
  const heavyKeys = [process.env.NVIDIA_API_KEY1, process.env.NVIDIA_HEAVY_API_KEY];
  const lightKeys = [process.env.NVIDIA_API_KEY2, process.env.NVIDIA_API_KEY];
  const key = (heavy ? [...heavyKeys, ...lightKeys] : [...lightKeys, ...heavyKeys]).flatMap(keys)[0];
  // Two-model rule: slot 1, else the slot 2 spare, else the defaults (see src/lib/ai/nvidia.ts).
  const slot = (a, b, fallback) => process.env[a]?.trim() || process.env[b]?.trim() || fallback;
  const model = heavy
    ? slot("AI_MODEL_HEAVY1", "AI_MODEL_HEAVY2", "nvidia/nemotron-3.5-super-vl-120b-a12b")
    : slot("AI_MODEL_LIGHT1", "AI_MODEL_LIGHT2", "nvidia/nemotron-3.5-lightning-30b-a3b");
  const base = "https://integrate.api.nvidia.com/v1";
  try {
    if (!key) throw new Error("credentials_missing");
    const endpoint = new URL(`${base.replace(/\/$/, "")}/chat/completions`);
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error("endpoint_invalid");
    if (free && endpoint.origin !== "https://integrate.api.nvidia.com") throw new Error("endpoint_invalid");
    console.log(`Model: ${model}`);
    console.log(`Checking the ${heavy ? "heavy" : "chat"} credential with a streaming request.`);
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "user", content: "Reply with a brief greeting." }], max_tokens: 64, stream: true }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) {
      const reasons = { 401: "key rejected", 403: "model access denied", 404: "model or endpoint unavailable", 400: "model/request rejected", 429: "quota or rate limit reached" };
      console.error(`Provider check failed: HTTP ${response.status}, ${reasons[response.status] ?? "provider unavailable"}. No provider response body was printed.`);
      await response.body?.cancel();
      process.exitCode = 1;
    } else {
      const reader = response.body?.getReader();
      if (!reader) throw new Error("stream_missing");
      const decoder = new TextDecoder();
      let pending = "";
      let receivedText = false;
      let doneMarker = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });
        const lines = pending.split("\n");
        pending = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (payload === "[DONE]") { doneMarker = true; continue; }
          const chunk = JSON.parse(payload);
          if (chunk.error) throw new Error("provider_stream_error");
          if (chunk.choices?.some(choice => typeof choice.delta?.content === "string" && choice.delta.content.trim())) receivedText = true;
        }
      }
      if (!receivedText || !doneMarker) throw new Error("no_complete_text_response");
      console.log("PASS: provider returned a complete text stream. Next test a chat message in the dashboard to verify authentication, Redis and database budget reservations.");
    }
  } catch (error) {
    const safeCodes = ["credentials_missing", "endpoint_invalid", "stream_missing", "provider_stream_error", "no_complete_text_response"];
    const reason = safeCodes.includes(error?.message) ? error.message : error?.name === "TimeoutError" ? "provider_timeout" : "connection_or_stream_failed";
    console.error(`Provider check failed: ${reason}. No secrets or provider content were printed.`);
    process.exitCode = 1;
  }
}
