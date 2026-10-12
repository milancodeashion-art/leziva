/** Shared error + response conventions for all server code. */
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "OUT_OF_STOCK"
  | "PAYMENT_FAILED"
  | "SHIPPING_FAILED"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  OUT_OF_STOCK: 409,
  PAYMENT_FAILED: 402,
  SHIPPING_FAILED: 502,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, string> | undefined;
  constructor(code: ErrorCode, message: string, details?: Record<string, string> | undefined) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.details = details;
  }
}

export type ApiSuccess<T> = { ok: true; data: T };
export type ApiFailure = {
  ok: false;
  error: { code: ErrorCode; message: string; details?: Record<string, string> | undefined };
};
export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export const ok = <T>(data: T): ApiSuccess<T> => ({ ok: true, data });

export function toFailure(err: unknown): ApiFailure {
  if (err instanceof AppError) {
    return { ok: false, error: { code: err.code, message: err.message, details: err.details } };
  }
  return { ok: false, error: { code: "INTERNAL_ERROR", message: "Something went wrong." } };
}

export function jsonError(err: unknown): Response {
  const body = toFailure(err);
  const status = err instanceof AppError ? err.status : 500;
  return Response.json(body, { status });
}
