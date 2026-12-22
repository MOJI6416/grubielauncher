import { describe, expect, it } from "vitest";
import {
  findMentionQuery,
  insertMention,
  isMentioned,
  matchMentions,
  splitMentions,
} from "./chatMentions";

const members = [
  { id: "1", nickname: "Alex" },
  { id: "2", nickname: "alexander" },
  { id: "3", nickname: "Big Steve" },
  { id: "4", nickname: "Маша_2" },
];

const names = (query: string) =>
  matchMentions(members, query).map((member) => member.nickname);

describe("findMentionQuery", () => {
  it("reads what is typed between the sign and the caret", () => {
    expect(findMentionQuery("привет @ale", 11)).toEqual({
      start: 7,
      query: "ale",
    });
    expect(findMentionQuery("@", 1)).toEqual({ start: 0, query: "" });
  });

  it("ignores addresses, other lines and a caret before the sign", () => {
    expect(findMentionQuery("mail@site.com", 13)).toBeNull();
    expect(findMentionQuery("@alex\nпойдём", 12)).toBeNull();
    expect(findMentionQuery("ну @alex", 2)).toBeNull();
    expect(findMentionQuery("@alex", null)).toBeNull();
  });

  it("forgets a caret left over from a longer text", () => {
    expect(findMentionQuery("", 9)).toBeNull();
  });
});

describe("matchMentions", () => {
  it("offers everyone for a bare sign and narrows by the start of the name", () => {
    expect(names("")).toHaveLength(members.length);
    expect(names("ale")).toEqual(["Alex", "alexander"]);
    expect(names("маш")).toEqual(["Маша_2"]);
  });

  it("finds a name by a word inside it", () => {
    expect(names("steve")).toEqual(["Big Steve"]);
  });

  it("closes once the name is written in full", () => {
    expect(names("big steve")).toEqual([]);
    expect(names("alex ")).toEqual([]);
    expect(names("nobody")).toEqual([]);
  });
});

describe("insertMention", () => {
  it("replaces the query and leaves the caret after a space", () => {
    expect(
      insertMention("ну @al", { start: 3, query: "al" }, "Alex", 100),
    ).toEqual({ value: "ну @Alex ", caret: 9 });
  });

  it("does not double the space before the rest of the text", () => {
    expect(
      insertMention("ну @al го", { start: 3, query: "al" }, "Alex", 100),
    ).toEqual({ value: "ну @Alex го", caret: 9 });
  });

  it("refuses a name that does not fit into the message", () => {
    expect(insertMention("@a", { start: 0, query: "a" }, "Alex", 4)).toBeNull();
  });
});

describe("splitMentions", () => {
  const mentions = [
    { id: "1", name: "Alex" },
    { id: "3", name: "Big Steve" },
  ];

  it("cuts the mentioned names out of the text", () => {
    expect(splitMentions("@alex и @Big Steve, го", mentions)).toEqual([
      { text: "@alex", ids: ["1"] },
      { text: " и ", ids: [] },
      { text: "@Big Steve", ids: ["3"] },
      { text: ", го", ids: [] },
    ]);
  });

  it("does not take a longer name for a mentioned one", () => {
    expect(splitMentions("@alexander", mentions)).toEqual([
      { text: "@alexander", ids: [] },
    ]);
  });

  it("leaves the text whole without mentions", () => {
    expect(splitMentions("@Alex", undefined)).toEqual([
      { text: "@Alex", ids: [] },
    ]);
  });
});

describe("isMentioned", () => {
  it("looks for the player among the mentioned", () => {
    expect(isMentioned([{ id: "1", name: "Alex" }], "1")).toBe(true);
    expect(isMentioned([{ id: "1", name: "Alex" }], "2")).toBe(false);
    expect(isMentioned(undefined, "1")).toBe(false);
    expect(isMentioned([{ id: "1", name: "Alex" }], undefined)).toBe(false);
  });
});
