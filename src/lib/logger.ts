/** Structured JSON logger. Never pass secrets, tokens, or full card/PII payloads. */
type Level = "debug" | "info" | "warn" | "error";

const REDACT = /(secret|token|password|authorization|key)/i;

function redact(meta?: Record<string, unknown>) {
  if (!meta) return undefined;
  return Object.fromEntries(
    Object.entries(meta).map(([k, v]) => [k, REDACT.test(k) ? "[redacted]" : v]),
  );
}

function log(level: Level, msg: string, meta?: Record<string, unknown>) {
  const line = JSON.stringify({ level, msg, time: new Date().toISOString(), ...redact(meta) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (m: string, meta?: Record<string, unknown>) => log("debug", m, meta),
  info: (m: string, meta?: Record<string, unknown>) => log("info", m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => log("warn", m, meta),
  error: (m: string, meta?: Record<string, unknown>) => log("error", m, meta),
};
