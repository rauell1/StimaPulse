/** Refuse to migrate the production endpoint, including its pooled alias. */
export function e2eMigrationUrl(testUrl: string | undefined, productionUrl: string | undefined): string {
  if (!testUrl || !productionUrl) {
    throw new Error("E2E_DATABASE_URL and the production DATABASE_URL_UNPOOLED are required to verify database isolation.");
  }
  const parse = (value: string) => {
    const url = new URL(value);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname.endsWith(".neon.tech")) {
      throw new Error("CI migrations require a Neon Postgres endpoint.");
    }
    url.hostname = url.hostname.replace(/-pooler(?=\.)/, "");
    return url;
  };
  const target = parse(testUrl);
  if (target.hostname === parse(productionUrl).hostname) {
    throw new Error("E2E migrations must use a separate Neon endpoint from production.");
  }
  return target.toString();
}
