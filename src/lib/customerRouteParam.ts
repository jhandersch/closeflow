/**
 * Next.js has already decoded dynamic route segments before exposing them via
 * useParams(). Preserve that value as-is; decoding it again can throw for a
 * literal percent sign or change an identifier containing an encoded token.
 */
export function getCustomerRouteId(value: unknown): string {
  return typeof value === "string" ? value : "";
}
