export const SUPPORTED_WORKSPACE_FILE_EXTENSIONS = ["pdf", "png", "jpg", "jpeg", "txt"] as const;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_IEND = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];

const startsWithBytes = (bytes: Uint8Array, signature: number[]) =>
  bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value);

const endsWithBytes = (bytes: Uint8Array, signature: number[]) =>
  bytes.length >= signature.length && signature.every((value, index) => bytes[bytes.length - signature.length + index] === value);

function isPdf(bytes: Uint8Array) {
  if (bytes.length < 10) return false;
  const header = new TextDecoder("ascii").decode(bytes.subarray(0, Math.min(bytes.length, 1024)));
  const trailer = new TextDecoder("ascii").decode(bytes.subarray(Math.max(0, bytes.length - 2048)));
  return header.includes("%PDF-") && trailer.includes("%%EOF");
}

function isPng(bytes: Uint8Array) {
  return bytes.length >= 45
    && startsWithBytes(bytes, PNG_SIGNATURE)
    && bytes[8] === 0 && bytes[9] === 0 && bytes[10] === 0 && bytes[11] === 13
    && bytes[12] === 0x49 && bytes[13] === 0x48 && bytes[14] === 0x44 && bytes[15] === 0x52
    && endsWithBytes(bytes, PNG_IEND);
}

function isJpeg(bytes: Uint8Array) {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && endsWithBytes(bytes, [0xff, 0xd9]);
}

function isPlainUtf8Text(bytes: Uint8Array) {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return false;
  }
  return !bytes.some((value) => (value < 0x20 && value !== 0x09 && value !== 0x0a && value !== 0x0d) || value === 0x7f);
}

export function isSupportedWorkspaceFile(filename: string, bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  const extension = filename.split(".").at(-1)?.toLowerCase();
  switch (extension) {
    case "pdf": return isPdf(bytes);
    case "png": return isPng(bytes);
    case "jpg":
    case "jpeg": return isJpeg(bytes);
    case "txt": return isPlainUtf8Text(bytes);
    default: return false;
  }
}
