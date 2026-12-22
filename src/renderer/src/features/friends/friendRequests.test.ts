import { describe, expect, it } from "vitest";
import type { IFriendRequest } from "@/types/IFriend";
import { isWithdrawnRequest } from "./friendRequests";

function request(type: IFriendRequest["type"]): IFriendRequest {
  return {
    requestId: "r1",
    type,
    user: { _id: "peer", nickname: "peer" },
  } as IFriendRequest;
}

describe("isWithdrawnRequest", () => {
  it("knows the sender took the request back", () => {
    expect(
      isWithdrawnRequest(
        request("recipient"),
        { type: "reject", actorId: "peer" },
        "me",
      ),
    ).toBe(true);
    expect(
      isWithdrawnRequest(
        request("requester"),
        { type: "reject", actorId: "me" },
        "me",
      ),
    ).toBe(true);
  });

  it("does not hide a real refusal", () => {
    expect(
      isWithdrawnRequest(
        request("requester"),
        { type: "reject", actorId: "peer" },
        "me",
      ),
    ).toBe(false);
    expect(
      isWithdrawnRequest(
        request("recipient"),
        { type: "reject", actorId: "me" },
        "me",
      ),
    ).toBe(false);
  });

  it("ignores accepted and unknown requests", () => {
    expect(
      isWithdrawnRequest(
        request("recipient"),
        { type: "accept", actorId: "peer" },
        "me",
      ),
    ).toBe(false);
    expect(
      isWithdrawnRequest(undefined, { type: "reject", actorId: "peer" }, "me"),
    ).toBe(false);
  });
});
