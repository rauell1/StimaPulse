/** Only allowlisted diagnostics leave the server. Never return provider bodies or keys. */
export function assistantFailure(error: unknown) {
  const value = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const message = typeof value.message === "string" ? value.message : "";
  const cause = value.cause && typeof value.cause === "object" ? value.cause as Record<string, unknown> : {};
  const response = value.response && typeof value.response === "object" ? value.response as Record<string, unknown> : {};

  const rawStatus =
    typeof value.statusCode === "number"
      ? value.statusCode
      : typeof value.status === "number"
        ? value.status
        : typeof cause.statusCode === "number"
          ? cause.statusCode
          : typeof cause.status === "number"
            ? cause.status
            : typeof response.status === "number"
              ? response.status
              : undefined;

  let providerStatus = rawStatus;
  if (providerStatus === undefined) {
    const statusMatch = /(?:status\s*(?:code)?|error\s*code|response)\s*[:=]?\s*([45]\d\d)/i.exec(message);
    if (statusMatch) providerStatus = Number.parseInt(statusMatch[1]!, 10);
  }

  let code = "assistant_unavailable";
  let text = "The assistant could not respond. Please try again in a moment.";
  let status = 503;
  if (message.includes("AI budget pricing is not configured")) {
    code = "ai_budget_not_configured";
    text = "The assistant's usage budget has not been set up. Please contact your administrator.";
  } else if (message.includes("Invalid runtime configuration")) {
    code = "ai_configuration_invalid";
    text = "The assistant's settings need attention. Please contact your administrator.";
  } else if (providerStatus === 402 || /credit|insufficient|payment required|billing|quota exceeded/i.test(message)) {
    code = "ai_credits_exhausted";
    text = "The AI service credits have expired or the quota was reached. Please update your AI service credits or NVIDIA API key in workspace settings.";
    status = 402;
  } else if (providerStatus === 401 || providerStatus === 403 || /unauthorized|invalid api key|access denied|forbidden/i.test(message)) {
    code = "provider_access_denied";
    text = "The AI service rejected access. Please contact your administrator.";
  } else if (providerStatus === 429) {
    code = "provider_rate_limited";
    text = "The AI service is busy. Please wait a moment before trying again.";
    status = 429;
  } else if (providerStatus === 400 || providerStatus === 404 || providerStatus === 422) {
    code = "provider_request_rejected";
    text = "The AI service could not accept this request. Please contact your administrator.";
  } else if (message.includes("NVIDIA_API_KEY is required")) {
    code = "ai_credentials_missing";
    text = "The assistant has not been connected to its AI service. Please contact your administrator.";
  } else if (value.name === "TimeoutError" || value.name === "AbortError" || /timeout|timed out|ETIMEDOUT/i.test(message)) {
    code = "provider_timeout";
    text = "The AI service took too long to respond. Please try again.";
  } else if (providerStatus && providerStatus >= 500) {
    code = "provider_service_error";
    text = "The upstream AI service is temporarily experiencing difficulties. Please try again shortly.";
    status = 502;
  }
  return { code, error: text, status, providerStatus };
}
