import { describe, expect, it } from "vitest";
import {
  inviteErrorReason,
  operationErrorMessage,
  operationErrorReason,
} from "./useVoicePing";

const t = (key: string) =>
  key === "friends.toastErrors.not_in_voice"
    ? "Вы не в голосовой комнате группы"
    : key === "friends.toastErrors.unknown"
      ? "Не удалось выполнить действие"
      : key;

describe("operationErrorMessage", () => {
  it("uses the translated reason when the code is known", () => {
    expect(operationErrorMessage(t, "not_in_voice")).toBe(
      "Вы не в голосовой комнате группы",
    );
  });

  it("falls back to the generic message for an unmapped code", () => {
    expect(operationErrorMessage(t, "brand_new_code")).toBe(
      "Не удалось выполнить действие",
    );
  });

  it("falls back when the server sends no code at all", () => {
    expect(operationErrorMessage(t, undefined)).toBe(
      "Не удалось выполнить действие",
    );
  });
});

describe("operationErrorReason", () => {
  it("returns the reason for a known code", () => {
    expect(operationErrorReason(t, "not_in_voice")).toBe(
      "Вы не в голосовой комнате группы",
    );
  });

  it("stays empty when there is nothing to add to the title", () => {
    expect(operationErrorReason(t, "unknown")).toBeUndefined();
    expect(operationErrorReason(t, "brand_new_code")).toBeUndefined();
    expect(operationErrorReason(t, undefined)).toBeUndefined();
  });
});

describe("inviteErrorReason", () => {
  const tr = (key: string) =>
    key === "friends.inviteErrors.not_friend"
      ? "Приглашать можно только друзей"
      : key === "friends.toastErrors.timeout"
        ? "Сервер Grubie не ответил"
        : key;

  it("explains a known invite refusal", () => {
    expect(inviteErrorReason(tr, "not_friend")).toBe(
      "Приглашать можно только друзей",
    );
  });

  it("names a connection problem", () => {
    expect(inviteErrorReason(tr, "timeout")).toBe("Сервер Grubie не ответил");
  });

  it("stays empty for an unknown or unmapped code", () => {
    expect(inviteErrorReason(tr, "unknown")).toBeUndefined();
    expect(inviteErrorReason(tr, "brand_new_code")).toBeUndefined();
    expect(inviteErrorReason(tr, undefined)).toBeUndefined();
  });
});
