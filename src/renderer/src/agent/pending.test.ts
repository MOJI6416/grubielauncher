import { describe, expect, it } from "vitest";
import {
  answerUser,
  cancelWaiters,
  stopWaiters,
  STOP_ANSWER,
  waitForUser,
} from "./pending";

describe("agent waiters", () => {
  it("resolves with the answer the user picked", async () => {
    const pending = waitForUser("permission-1");
    answerUser("permission-1", "once");

    await expect(pending).resolves.toBe("once");
  });

  it("tells a stop apart from a decline", async () => {
    const declined = waitForUser("permission-2");
    cancelWaiters();
    await expect(declined).resolves.toBeNull();

    const stopped = waitForUser("permission-3");
    stopWaiters();
    await expect(stopped).resolves.toBe(STOP_ANSWER);
  });

  it("leaves the questions of another chat alone", async () => {
    const left = waitForUser("permission-5", "chat-1");
    const open = waitForUser("permission-6", "chat-2");

    stopWaiters("chat-1");
    cancelWaiters("chat-1");
    answerUser("permission-6", "once");

    await expect(left).resolves.toBe(STOP_ANSWER);
    await expect(open).resolves.toBe("once");
  });

  it("ignores an answer for a waiter that is already gone", () => {
    expect(() => answerUser("permission-4", "once")).not.toThrow();
  });
});
