/**
 * The visitor's address, for API calls this server makes on a visitor's behalf.
 *
 * The API limits requests per address. Without this, every page rendered here would count against one address, the web
 * server's, and a single busy visitor could use up the limit for everyone.
 *
 * The edge proxy (Coolify's Traefik) replaces any X-Forwarded-For a visitor sends, so the first entry is the real address.
 */
export function clientAddress(forwardedFor: string | null | undefined): string | undefined {
  const first = forwardedFor?.split(",")[0]?.trim() ?? "";
  return /^[0-9A-Fa-f.:]{2,45}$/.test(first) ? first : undefined;
}
