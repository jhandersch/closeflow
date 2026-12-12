import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const decodeBase64 = (value: string): Buffer | null => {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return null;
  const decoded = Buffer.from(value, "base64");
  return decoded.toString("base64") === value ? decoded : null;
};

const getKey = (secret = process.env.INTEGRATIONS_ENCRYPTION_KEY) => {
  const key = secret ? decodeBase64(secret) : null;
  if (!key || key.length !== 32) {
    throw new Error("INTEGRATIONS_ENCRYPTION_KEY must be a base64-encoded 32 byte key.");
  }
  return key;
};

const getOAuthStateKey = (secret?: string) =>
  getKey(secret ?? process.env.INTEGRATIONS_STATE_HMAC_KEY ?? process.env.INTEGRATIONS_ENCRYPTION_KEY);

export const isEncryptionConfigured = () => {
  try {
    getKey();
    return true;
  } catch {
    return false;
  }
};

export function encryptJson(value: unknown, secret?: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64")).join(".");
}

export function decryptJson<T>(payload: string, secret?: string): T {
  const parts = payload.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted payload.");
  const [encodedIv, encodedTag, encodedData] = parts;
  const iv = decodeBase64(encodedIv);
  const tag = decodeBase64(encodedTag);
  const data = decodeBase64(encodedData);
  if (!iv || iv.length !== 12 || !tag || tag.length !== 16 || !data || data.length === 0) {
    throw new Error("Invalid encrypted payload.");
  }
  const decipher = createDecipheriv("aes-256-gcm", getKey(secret), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")) as T;
}

const STATE_TTL_MS = 10 * 60 * 1000;

export function signOAuthState(userId: string, secret?: string, now = Date.now()) {
  const payload = `${userId}.${now}.${randomBytes(16).toString("hex")}`;
  const signature = createHmac("sha256", getOAuthStateKey(secret)).update(payload).digest("hex");
  return Buffer.from(`${payload}.${signature}`).toString("base64url");
}

export function verifyOAuthState(
  state: string,
  userId: string,
  secret?: string,
  now = Date.now(),
) {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(state)) return false;
    const decoded = Buffer.from(state, "base64url").toString("utf8");
    if (Buffer.from(decoded, "utf8").toString("base64url") !== state) return false;
    const lastDot = decoded.lastIndexOf(".");
    if (lastDot < 0) return false;
    const payload = decoded.slice(0, lastDot);
    const signatureHex = decoded.slice(lastDot + 1);
    if (!/^[a-f0-9]{64}$/.test(signatureHex)) return false;
    const signature = Buffer.from(signatureHex, "hex");
    const expected = createHmac("sha256", getOAuthStateKey(secret)).update(payload).digest();
    if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) return false;
    const [stateUser, issuedAt] = payload.split(".");
    return stateUser === userId && now - Number(issuedAt) >= 0 && now - Number(issuedAt) <= STATE_TTL_MS;
  } catch {
    return false;
  }
}
