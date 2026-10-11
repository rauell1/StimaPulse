// Run explicitly on a trusted machine with the same settings as the deployment.
// This makes one small provider request and can consume quota. Never prints secrets.
const requiredBudget = ["AI_INPUT_MICROUSD_PER_MILLION_TOKENS", "AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS", "AI_DAILY_BUDGET_MICROUSD"];
const problems = requiredBudget.filter(name => !Number.isSafeInteger(Number(process.env[name])) || Number(process.env[name]) < 1 || Number(process.env[name]) > 1_000_000_000);
if (problems.length) {
  console.error(`Chat is blocked before contacting NVIDIA. Set positive integer values for: ${problems.join(", ")}`);
  process.exitCode = 1;
} else {
  const keys = raw => (raw ?? "").split(/[\n,;\s]+/).map(key => key.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  const documentKey = keys(process.env.NVIDIA_DOCUMENT_API_KEY)[0];
  const key = documentKey ?? keys(process.env.NVIDIA_API_KEY)[0];
  const model = documentKey ? (process.env.NVIDIA_DOCUMENT_MODEL?.trim() || "openai/gpt-oss-20b") : "meta/llama-3.1-70b-instruct";
  const base = documentKey ? (process.env.NVIDIA_DOCUMENT_BASE_URL?.trim() || "https://integrate.api.nvidia.com/v1") : "https://integrate.api.nvidia.com/v1";
  try {
    if (!key) throw new Error("credentials_missing");
    const endpoint = new URL(`${base.replace(/\/$/, "")}/chat/completions`);
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error("endpoint_invalid");
    console.log(`Checking the ${documentKey ? "document" : "chat"} credential used by the assistant with a streaming request.`);
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "user", content: "Reply with a brief greeting." }], max_tokens: 1500, stream: true }),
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
