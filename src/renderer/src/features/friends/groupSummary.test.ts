import { describe, expect, it } from "vitest";
import {
  applyGroupsSummary,
  groupPreviewOf,
  normalizeGroupsSummary,
  setGroupPreview,
  type GroupPreview,
  type GroupSummary,
} from "./groupSummary";

function preview(patch: Partial<GroupPreview> = {}): GroupPreview {
  return {
    id: "m1",
    seq: 10,
    senderId: "mate",
    senderName: "Mate",
    type: "text",
    value: "hello",
    time: "2026-12-22T10:00:00.000Z",
    ...patch,
  };
}

function summary(patch: Partial<GroupSummary> = {}): GroupSummary {
  return {
    groupId: "g1",
    unread: 0,
    mentions: 0,
    lastSeq: 10,
    lastMessage: preview(),
    ...patch,
  };
}

const empty = { unreads: {}, mentions: {}, previews: {} };

describe("normalizeGroupsSummary", () => {
  it("reads counters as numbers and keeps the author of the last message", () => {
    const [group] = normalizeGroupsSummary({
      groups: [
        {
          groupId: "g1",
          unread: "3",
          mentions: -1,
          lastSeq: 10,
          lastMessage: preview(),
        },
        { unread: 5 },
      ],
    })!;

    expect(group).toMatchObject({ groupId: "g1", unread: 3, mentions: 0 });
    expect(group.lastMessage).toMatchObject({
      value: "hello",
      senderName: "Mate",
    });
  });

  it("tells a broken answer from an empty one", () => {
    expect(normalizeGroupsSummary({ groups: [] })).toEqual([]);
    expect(normalizeGroupsSummary({})).toBeNull();
    expect(normalizeGroupsSummary(null)).toBeNull();
  });
});

describe("applyGroupsSummary", () => {
  it("takes the counters of the server over the local ones", () => {
    const next = applyGroupsSummary(
      [summary({ unread: 4, mentions: 1 }), summary({ groupId: "g2" })],
      { ...empty, unreads: { g1: 1, g2: 9, left: 2 } },
    );

    expect(next.unreads).toEqual({ g1: 4 });
    expect(next.mentions).toEqual({ g1: 1 });
  });

  it("does not count the group that is open", () => {
    const next = applyGroupsSummary([summary({ unread: 4 })], empty, "g1");

    expect(next.unreads).toEqual({});
    expect(next.previews.g1.value).toBe("hello");
  });

  it("keeps a message that arrived while the answer was on its way", () => {
    const fresh = preview({ id: "m2", seq: 11, value: "newer" });
    const next = applyGroupsSummary([summary({ unread: 1 })], {
      unreads: { g1: 2 },
      mentions: { g1: 1 },
      previews: { g1: fresh },
    });

    expect(next.unreads).toEqual({ g1: 2 });
    expect(next.mentions).toEqual({ g1: 1 });
    expect(next.previews.g1).toBe(fresh);
  });
});

describe("group previews", () => {
  it("skips messages of the system", () => {
    const time = "2026-12-22T10:00:00.000Z" as unknown as Date;
    expect(
      groupPreviewOf(
        { sender: "mate", message: { _type: "system", value: "{}" }, time },
        "Mate",
      ),
    ).toBeNull();
    expect(
      groupPreviewOf(
        { sender: "mate", message: { _type: "text", value: "го" }, time },
        "Mate",
      ),
    ).toMatchObject({ value: "го", senderName: "Mate" });
  });

  it("does not go back to an older message", () => {
    const previews = { g1: preview({ seq: 11 }) };

    expect(setGroupPreview(previews, "g1", preview({ seq: 10 }))).toBe(
      previews,
    );
    expect(
      setGroupPreview(previews, "g1", preview({ id: "m3", seq: 12 })).g1.id,
    ).toBe("m3");
  });
});
