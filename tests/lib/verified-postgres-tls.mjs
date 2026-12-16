import { readFileSync } from "node:fs";

// Remote test connections must use the CA downloaded from the project dashboard.
export function verifiedPostgresTls(certificatePath = process.env.CLOSEFLOW_DB_ROOT_CERT) {
  if (!certificatePath) {
    throw new Error("Set CLOSEFLOW_DB_ROOT_CERT to the Supabase database CA certificate.");
  }
  const ca = readFileSync(certificatePath, "utf8");
  if (!ca.includes("-----BEGIN CERTIFICATE-----")) {
    throw new Error("The database CA file must contain a PEM certificate.");
  }
  return { ca, rejectUnauthorized: true };
}
