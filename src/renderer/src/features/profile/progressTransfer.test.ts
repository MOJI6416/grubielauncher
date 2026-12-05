import { describe, expect, it } from "vitest";
import type { ILocalAccount } from "@/types/Account";
import { transferCandidates } from "./progressTransfer";

function token(sub: string): string {
  const payload = {
    sub,
    uuid: `uuid-${sub}`,
    exp: 1,
    auth: { accessToken: "provider-token", expiresAt: 1 },
  };
  return `x.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.y`;
}

function account(
  type: string,
  nickname: string,
  sub: string | null,
): ILocalAccount {
  return {
    type,
    nickname,
    ...(sub ? { accessToken: token(sub) } : {}),
  } as ILocalAccount;
}

describe("transferCandidates", () => {
  const licence = account("microsoft", "Steve", "user-ms");
  const ely = account("elyby", "Steve", "user-ely");

  it("offers the player's other signed-in accounts", () => {
    expect(transferCandidates([licence, ely], licence)).toEqual([ely]);
  });

  it("skips the current account, accounts without a session and duplicates", () => {
    const twin = account("elyby", "Steve2", "user-ely");
    const signedOut = account("littleskin", "Alex", null);
    const sameUser = account("microsoft", "Steve", "user-ms");

    expect(
      transferCandidates([licence, ely, twin, signedOut, sameUser], licence),
    ).toEqual([ely]);
  });

  it("offers nothing without a current account", () => {
    expect(transferCandidates([licence, ely], null)).toEqual([]);
  });
});
