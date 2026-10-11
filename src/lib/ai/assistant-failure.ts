/** Only allowlisted diagnostics leave the server. Never return provider bodies or keys. */
export function assistantFailure(error: unknown) {
  const value = error && typeof error === "object" ? error as { message?: string; statusCode?: number; name?: string; cause?: unknown } : {};
  const message = typeof value.message === "string" ? value.message : "";
  const providerStatus = typeof value.statusCode === "number" ? value.statusCode : undefined;
  let code = "assistant_unavailable";
  let text = "The assistant could not respond. Please try again in a moment.";
  let status = 503;
  if (message.includes("AI budget pricing is not configured")) {
    code = "ai_budget_not_configured";
    text = "The assistant's usage budget has not been set up. Please contact your administrator.";
  } else if (message.includes("Invalid runtime configuration")) {
    code = "ai_configuration_invalid";
    text = "The assistant's settings need attention. Please contact your administrator.";
  } else if (providerStatus === 401 || providerStatus === 403) {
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
  }
  return { code, error: text, status, providerStatus };
}
