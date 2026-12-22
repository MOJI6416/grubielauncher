import { describe, expect, it } from "vitest";
import { dropFailedIds, keepPendingIds } from "./pendingIds";

describe("dropFailedIds", () => {
  const operations = new Map([
    ["req-1", "acceptFriendRequest"],
    ["req-2", "rejectFriendRequest"],
  ]);

  it("frees only the requests of the operation that failed", () => {
    expect(
      dropFailedIds(["req-1", "req-2"], operations, "acceptFriendRequest"),
    ).toEqual(["req-2"]);
    expect(
      dropFailedIds(["req-1", "req-2"], operations, "friendRemove"),
    ).toEqual(["req-1", "req-2"]);
  });

  it("frees everything when the server did not name the operation", () => {
    expect(dropFailedIds(["req-1", "req-2"], operations, undefined)).toEqual(
      [],
    );
  });
});

describe("keepPendingIds", () => {
  it("returns the very same array when nothing was answered", () => {
    const ids = ["req-1", "req-2"];
    expect(keepPendingIds(ids, ["req-1", "req-2", "req-3"])).toBe(ids);
  });

  it("keeps identity when the known list grows", () => {
    const ids = ["req-1"];
    const grown = keepPendingIds(ids, ["req-1", "stranger"]);
    expect(grown).toBe(ids);
  });

  it("drops ids the server answered", () => {
    const ids = ["req-1", "req-2"];
    const next = keepPendingIds(ids, ["req-2"]);

    expect(next).not.toBe(ids);
    expect(next).toEqual(["req-2"]);
  });

  it("empties out when everything was answered", () => {
    expect(keepPendingIds(["req-1"], [])).toEqual([]);
  });

  it("leaves an empty list alone", () => {
    const ids: string[] = [];
    expect(keepPendingIds(ids, ["req-1"])).toBe(ids);
  });
});
