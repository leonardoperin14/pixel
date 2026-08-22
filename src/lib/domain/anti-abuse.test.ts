import { describe, expect, it } from "vitest";

import { isNewAccount } from "@/lib/domain/anti-abuse";

describe("reservation anti-abuse policy", () => {
  it("recognizes a recent D1 account timestamp", () => {
    const now = Date.parse("2026-08-22T18:00:00Z");
    expect(isNewAccount("2026-08-22 17:59:00", now)).toBe(true);
    expect(isNewAccount("2026-08-21 17:59:00", now)).toBe(false);
  });

  it("does not treat invalid or future timestamps as new accounts", () => {
    const now = Date.parse("2026-08-22T18:00:00Z");
    expect(isNewAccount("invalid", now)).toBe(false);
    expect(isNewAccount("2026-08-22 18:01:00", now)).toBe(false);
  });
});
