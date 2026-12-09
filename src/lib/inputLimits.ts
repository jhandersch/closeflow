export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
export const MAX_CSV_IMPORT_BYTES = 4 * 1024 * 1024;
export const MAX_WORKSPACE_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_WORKSPACE_UPLOAD_REQUEST_BYTES = 4.5 * 1024 * 1024;
export const MAX_STRIPE_WEBHOOK_REQUEST_BYTES = 4 * 1024 * 1024;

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
        // A cloned request body uses a tee. Awaiting cancellation of one branch
        // can wait for the other branch to close, which may be held by Proxy.
        void reader.cancel().catch(() => {});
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

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const apiRequestBodyLimit = (method: string, pathname: string): number | null => {
  if (!WRITE_METHODS.has(method.toUpperCase())) return null;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) return null;
  if (pathname === "/api/files" || pathname.startsWith("/api/files/")) return MAX_WORKSPACE_UPLOAD_REQUEST_BYTES;
  if (pathname === "/api/leads/import" || pathname === "/api/customers/import") return MAX_CSV_IMPORT_BYTES;
  if (pathname === "/api/stripe/webhook") return MAX_STRIPE_WEBHOOK_REQUEST_BYTES;
  return DEFAULT_MAX_BODY_BYTES;
};

export const isOversizedApiRequest = (
  method: string,
  pathname: string,
  contentLength: string | null,
): boolean => {
  const maxBytes = apiRequestBodyLimit(method, pathname);
  if (maxBytes === null) return false;
  if (contentLength === null) return false;

  if (!/^\d+$/.test(contentLength)) return true;
  const bytes = Number(contentLength);
  return !Number.isSafeInteger(bytes) || bytes > maxBytes;
};

export const isLimitedApiWrite = (method: string, pathname: string): boolean => {
  return apiRequestBodyLimit(method, pathname) !== null;
};

export async function hasOversizedApiBody(request: Request, maxBytes: number = DEFAULT_MAX_BODY_BYTES): Promise<boolean> {
  // Proxy inspects the body before forwarding the request to its Route Handler.
  // Consume a clone so the original stream remains readable by the downstream handler.
  return (await readRequestBodyWithinLimit(request.clone(), maxBytes)) === null;
}
