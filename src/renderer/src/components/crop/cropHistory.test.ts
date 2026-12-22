import { describe, expect, it } from "vitest";
import {
  commit,
  continueGesture,
  groupStart,
  redo,
  startHistory,
  undo,
} from "./cropHistory";

const step = (value: number) => ({ value });

describe("crop history", () => {
  it("goes back and forward one step at a time", () => {
    const [a, b, c] = [step(1), step(2), step(3)];
    const done = commit(commit(startHistory(a), b), c);
    expect(undo(done).present).toBe(b);
    expect(undo(undo(done)).present).toBe(a);
    expect(undo(undo(undo(done))).present).toBe(a);
    expect(redo(undo(done)).present).toBe(c);
    expect(redo(done)).toBe(done);
  });

  it("treats one drag as one step", () => {
    const start = step(0);
    let history = startHistory(start);
    for (let index = 1; index <= 20; index += 1) {
      history = commit(history, step(index), "drag:1");
      expect(groupStart(history, "drag:1")).toBe(start);
    }
    expect(history.present.value).toBe(20);
    expect(undo(history).present).toBe(start);

    const second = commit(history, step(21), "drag:2");
    expect(undo(second).present.value).toBe(20);
    expect(groupStart(second, "drag:3")).toBe(second.present);
  });

  it("does not glue a new drag to a step that was undone", () => {
    const dragged = commit(startHistory(step(0)), step(1), "drag");
    const next = commit(undo(dragged), step(5), "drag");
    expect(undo(next).present.value).toBe(0);
    expect(next.future).toEqual([]);
  });

  it("ignores a change that changes nothing", () => {
    const history = startHistory(step(0));
    expect(commit(history, history.present)).toBe(history);
  });

  it("splits wheel steps into gestures by a pause", () => {
    const first = continueGesture(null, "wheel", 1000);
    const second = continueGesture(first, "wheel", 1500);
    const third = continueGesture(second, "wheel", 2050);
    const later = continueGesture(third, "wheel", 2700);
    expect(second.id).toBe(first.id);
    expect(third.id).toBe(first.id);
    expect(later.id).not.toBe(first.id);
    expect(continueGesture(first, "keys", 1010).id).not.toBe(first.id);
  });

  it("does not grow without limit", () => {
    let history = startHistory(step(0));
    for (let index = 1; index <= 500; index += 1) {
      history = commit(history, step(index));
    }
    expect(history.past).toHaveLength(100);
    expect(undo(history).present.value).toBe(499);
  });
});
