import { describe, expect, it } from "vitest";
import {
  BOTTOM_THRESHOLD,
  distanceToBottom,
  firstVisibleIndex,
  nextPinned,
  wasClamped,
} from "./chatScroll";

const metrics = (scrollTop: number, scrollHeight = 2000) => ({
  scrollTop,
  scrollHeight,
  clientHeight: 500,
});

describe("wasClamped", () => {
  const clientHeight = 400;

  it("recognises a scroll the browser made because the chat got shorter", () => {
    expect(
      wasClamped(5516, 6020, {
        scrollTop: 5493,
        scrollHeight: 5893,
        clientHeight,
      }),
    ).toBe(true);
  });

  it("does not take a player's own scroll for it", () => {
    const metrics = { scrollTop: 500, scrollHeight: 6020, clientHeight };
    expect(wasClamped(600, 6020, metrics)).toBe(false);
    expect(wasClamped(600, 6100, metrics)).toBe(false);
    expect(
      wasClamped(5400, 6020, {
        scrollTop: 5500,
        scrollHeight: 5900,
        clientHeight,
      }),
    ).toBe(false);
  });
});

describe("nextPinned", () => {
  it("stays at the bottom when late content makes the chat taller", () => {
    expect(distanceToBottom(metrics(1500, 2400))).toBe(400);
    expect(nextPinned(true, 1500, metrics(1500, 2400))).toBe(true);
  });

  it("lets go only when the player scrolls up", () => {
    expect(nextPinned(true, 1500, metrics(1200))).toBe(false);
  });

  it("does not take a nudge near the bottom for leaving it", () => {
    expect(nextPinned(true, 1500, metrics(1500 - BOTTOM_THRESHOLD + 1))).toBe(
      true,
    );
  });

  it("returns to the bottom once the player scrolls back down", () => {
    expect(nextPinned(false, 1200, metrics(1490))).toBe(true);
  });

  it("keeps an old position while scrolling down through history", () => {
    expect(nextPinned(false, 300, metrics(700))).toBe(false);
  });
});

describe("firstVisibleIndex", () => {
  const boxes = [0, 100, 200, 300].map((top) => ({ top, bottom: top + 100 }));
  const find = (viewTop: number) =>
    firstVisibleIndex(boxes.length, (index) => boxes[index], viewTop);

  it("finds the row that is cut by the top edge", () => {
    expect(find(150)).toBe(1);
  });

  it("skips a row that ends exactly at the edge", () => {
    expect(find(200)).toBe(2);
  });

  it("answers for the ends and for an empty chat", () => {
    expect(find(-50)).toBe(0);
    expect(find(400)).toBe(-1);
    expect(firstVisibleIndex(0, (index) => boxes[index], 0)).toBe(-1);
  });
});
