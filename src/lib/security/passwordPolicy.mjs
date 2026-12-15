export const MAX_MANAGED_BCRYPT_PASSWORD_BYTES = 72;

/**
 * @param {string} password
 * @returns {boolean}
 */
export function exceedsManagedPasswordByteLimit(password) {
  return (
    new TextEncoder().encode(password).byteLength >
    MAX_MANAGED_BCRYPT_PASSWORD_BYTES
  );
}
