export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
export const MAX_CSV_IMPORT_BYTES = 4 * 1024 * 1024;
export const MAX_WORKSPACE_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_WORKSPACE_UPLOAD_REQUEST_BYTES = 4.5 * 1024 * 1024;

export async function readRequestBodyWithinLimit(
  request: Request,
  maxBytes: number,
): Promise<ArrayBuffer | null> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) return null;
    const declaredBytes = Number(contentLength);
    if (!Number.isSafeInteger(declaredBytes) || declaredBytes > maxBytes) return null;
  }

  const reader = request.body?.getReader();
  if (!reader) return new ArrayBuffer(0);
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const buffer = new ArrayBuffer(totalBytes);
  const body = new Uint8Array(buffer);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return buffer;
}

// Routes that legitimately receive large payloads (they enforce their own limits).
const LARGE_BODY_PREFIXES = [
  "/api/leads/import",
  "/api/customers/import",
  "/api/files",
  "/api/profile/avatar",
  "/api/stripe/webhook",
];

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const isOversizedApiRequest = (
  method: string,
  pathname: string,
  contentLength: string | null,
  maxBytes: number = DEFAULT_MAX_BODY_BYTES,
): boolean => {
  if (!isLimitedApiWrite(method, pathname)) return false;
  if (!contentLength) return false;

  if (!/^\d+$/.test(contentLength)) return true;
  const bytes = Number(contentLength);
  return !Number.isSafeInteger(bytes) || bytes > maxBytes;
};

export const isLimitedApiWrite = (method: string, pathname: string): boolean => {
  if (!WRITE_METHODS.has(method.toUpperCase())) return false;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) return false;
  return !LARGE_BODY_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
};

export async function hasOversizedApiBody(request: Request, maxBytes: number = DEFAULT_MAX_BODY_BYTES): Promise<boolean> {
  return (await readRequestBodyWithinLimit(request, maxBytes)) === null;
}
