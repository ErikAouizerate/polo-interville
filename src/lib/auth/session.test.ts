import { describe, expect, it } from "vitest";
import { hashSecret, verifySecret } from "./pin";
import { createSessionToken, SESSION_TTL_SECONDS, verifySessionToken } from "./session";

describe("session tokens", () => {
  const secret = "s3cret";
  it("verifies a fresh token for the same tournament only", () => {
    const token = createSessionToken("t1", secret);
    expect(verifySessionToken(token, "t1", secret)).toBe(true);
    expect(verifySessionToken(token, "t2", secret)).toBe(false);
    expect(verifySessionToken(token, "t1", "other")).toBe(false);
  });
  it("rejects expired or tampered tokens", () => {
    const now = Date.now();
    const token = createSessionToken("t1", secret, now);
    expect(verifySessionToken(token, "t1", secret, now + (SESSION_TTL_SECONDS + 1) * 1000)).toBe(false);
    const [exp, mac] = token.split(".");
    expect(verifySessionToken(`${Number(exp) + 999}.${mac}`, "t1", secret)).toBe(false);
    expect(verifySessionToken(undefined, "t1", secret)).toBe(false);
    expect(verifySessionToken("garbage", "t1", secret)).toBe(false);
  });
});

describe("PIN hashing", () => {
  it("verifies the right PIN and rejects others", async () => {
    const stored = await hashSecret("1234");
    expect(stored).not.toContain("1234");
    expect(await verifySecret("1234", stored)).toBe(true);
    expect(await verifySecret("1235", stored)).toBe(false);
  });
});
