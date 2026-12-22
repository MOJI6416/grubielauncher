import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInviteTimers, INVITE_ANSWER_TIMEOUT_MS } from "./inviteTimers";

describe("createInviteTimers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps waiting for one friend after another one answered", () => {
    const onTimeout = vi.fn();
    const timers = createInviteTimers(onTimeout);

    timers.start("anna");
    timers.start("ben");
    timers.settle("ben");
    vi.advanceTimersByTime(INVITE_ANSWER_TIMEOUT_MS);

    expect(onTimeout.mock.calls).toEqual([["anna"]]);
  });

  it("gives every invite its own full time", () => {
    const onTimeout = vi.fn();
    const timers = createInviteTimers(onTimeout);

    timers.start("anna");
    vi.advanceTimersByTime(INVITE_ANSWER_TIMEOUT_MS - 1000);
    timers.start("ben");
    vi.advanceTimersByTime(1000);
    expect(onTimeout.mock.calls).toEqual([["anna"]]);

    vi.advanceTimersByTime(INVITE_ANSWER_TIMEOUT_MS - 1000);
    expect(onTimeout.mock.calls).toEqual([["anna"], ["ben"]]);
  });

  it("settles the oldest invite when the answer names nobody", () => {
    const onTimeout = vi.fn();
    const timers = createInviteTimers(onTimeout);

    timers.start("anna");
    timers.start("ben");
    timers.settle();
    vi.advanceTimersByTime(INVITE_ANSWER_TIMEOUT_MS);

    expect(onTimeout.mock.calls).toEqual([["ben"]]);
  });

  it("stays silent after it was cleared", () => {
    const onTimeout = vi.fn();
    const timers = createInviteTimers(onTimeout);

    timers.start("anna");
    timers.clear();
    vi.advanceTimersByTime(INVITE_ANSWER_TIMEOUT_MS);

    expect(onTimeout).not.toHaveBeenCalled();
  });
});
