import { sanitizeConsoleArgument } from "./logRedaction";

function write(level: "debug" | "error" | "info" | "log" | "warn", values: unknown[]) {
  console[level](...values.map(sanitizeConsoleArgument));
}

export const safeLog = {
  debug: (...values: unknown[]) => write("debug", values),
  error: (...values: unknown[]) => write("error", values),
  info: (...values: unknown[]) => write("info", values),
  log: (...values: unknown[]) => write("log", values),
  warn: (...values: unknown[]) => write("warn", values),
};
