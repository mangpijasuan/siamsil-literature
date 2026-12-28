/**
 * The visitor's address, for API calls this server makes on a visitor's behalf.
 *
 * The API limits requests per address. Without this, every page rendered here would count against one address, the web
 * server's, and a single busy visitor could use up the limit for everyone.
 *
 * The edge proxy (Coolify's Traefik) replaces any X-Forwarded-For a visitor sends, so the first entry is the real address.
 */
function isValidIpv4(value: string): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  return parts.every((part) => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
}

function isValidIpv6(value: string): boolean {
  if (!value.includes(":") || value.length > 45) return false;
  if ((value.match(/::/g) ?? []).length > 1) return false;
  const normalized = value.replace(/::/, ":0:");
  const groups = normalized.split(":").filter((g) => g.length > 0);
  if (groups.length < 1 || groups.length > 8) return false;
  return groups.every((group) => /^[0-9A-Fa-f]{1,4}$/.test(group) || isValidIpv4(group));
}

export function clientAddress(forwardedFor: string | null | undefined): string | undefined {
  const first = forwardedFor?.split(",")[0]?.trim() ?? "";
  if (!first) return undefined;
  return isValidIpv4(first) || isValidIpv6(first) ? first : undefined;
}
