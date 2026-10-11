/** One origin for communication links, metadata and public brand assets. */
export function publicAppOrigin(contextUrl?: string): string {
  const deploymentHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const value = process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_MARKETING_URL || contextUrl ||
    (deploymentHost ? `https://${deploymentHost}` : "https://energymonitoringdashboard.vercel.app");
  const url = new URL(value);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Public app origin must be an HTTP or HTTPS URL without credentials.");
  }
  return url.origin;
}
