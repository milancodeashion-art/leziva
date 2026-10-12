import { describe, expect, it } from "vitest";
import { AppError, ok, toFailure } from "@/lib/errors";

describe("error conventions", () => {
  it("wraps success", () => expect(ok(1)).toEqual({ ok: true, data: 1 }));
  it("maps AppError to its code", () => {
    const f = toFailure(new AppError("OUT_OF_STOCK", "Sold out"));
    expect(f.error.code).toBe("OUT_OF_STOCK");
    expect(new AppError("OUT_OF_STOCK", "x").status).toBe(409);
  });
  it("hides unknown error messages", () => {
    expect(toFailure(new Error("db password leaked")).error.message).toBe("Something went wrong.");
  });
});
