import { describe, expect, it } from "vitest";
import { readUnverifiedJwtPayload } from "./jwtPayload";

function tokenOf(payload: string | Uint8Array): string {
  const header = Buffer.from('{"alg":"HS256"}').toString("base64url");
  return `${header}.${Buffer.from(payload).toString("base64url")}.signature`;
}

describe("readUnverifiedJwtPayload", () => {
  it("reads the example token of RFC 7519", () => {
    const token =
      "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(readUnverifiedJwtPayload(token)).toEqual({
      iss: "joe",
      exp: 1300819380,
      "http://example.com/is_root": true,
    });
  });

  it("keeps Cyrillic, emoji and accents", () => {
    const payload = { nickname: "Ёжик_🦔_Łódź" };
    expect(readUnverifiedJwtPayload(tokenOf(JSON.stringify(payload)))).toEqual(
      payload,
    );
  });

  it("reads payloads that use the - and _ characters", () => {
    const payload = { value: "???>>>~~~ÿÿÿ" };
    const token = tokenOf(JSON.stringify(payload));
    expect(token.split(".")[1]).toMatch(/[-_]/);
    expect(readUnverifiedJwtPayload(token)).toEqual(payload);
  });

  it.each(["a", "ab", "abc", "abcd"])(
    "reads %j whatever padding its length would need",
    (sub) => {
      expect(
        readUnverifiedJwtPayload(tokenOf(JSON.stringify({ sub }))),
      ).toEqual({ sub });
    },
  );

  it("reads a payload that kept its padding", () => {
    const segment = Buffer.from('{"sub":"a"}').toString("base64");
    expect(segment).toMatch(/=$/);
    expect(readUnverifiedJwtPayload(`x.${segment}.y`)).toEqual({ sub: "a" });
  });

  it("does not look at the signature or the expiry", () => {
    const token = tokenOf(JSON.stringify({ sub: "a", exp: 1 }));
    const forged = `${token.split(".").slice(0, 2).join(".")}.forged`;
    expect(readUnverifiedJwtPayload(forged)).toEqual({ sub: "a", exp: 1 });
  });

  it("still reads a token with a broken character inside", () => {
    const bytes = Buffer.concat([
      Buffer.from('{"sub":"a","nickname":"'),
      Buffer.from([0xff]),
      Buffer.from('"}'),
    ]);
    expect(readUnverifiedJwtPayload<{ sub: string }>(tokenOf(bytes)).sub).toBe(
      "a",
    );
  });

  it.each([
    ["an empty string", ""],
    ["an opaque token", "0"],
    ["an empty payload", "header..signature"],
    ["a payload outside base64url", "header.{oops}.signature"],
    ["a payload of an impossible length", "header.abcde.signature"],
    ["a payload that is not JSON", tokenOf("hello")],
    ["a null payload", tokenOf("null")],
    ["a list payload", tokenOf("[1]")],
    ["a text payload", tokenOf('"text"')],
  ])("throws on %s", (_name, token) => {
    expect(() => readUnverifiedJwtPayload(token)).toThrow();
  });
});
