import { describe, expect, it } from "vitest";
import { extractBearerToken } from "./auth.js";

describe("bearer authorization header parsing", () => {
  it("extracts tokens with the standard bearer scheme", () => {
    expect(extractBearerToken("Bearer abc.def.ghi")).toBe("abc.def.ghi");
    expect(extractBearerToken("bearer   token-value")).toBe("token-value");
  });
  it("rejects missing, malformed and non-bearer credentials", () => {
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken("")).toBeNull();
    expect(extractBearerToken("Basic token-value")).toBeNull();
    expect(extractBearerToken("Bearer token extra")).toBeNull();
  });
});
