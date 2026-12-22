import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultStore } from "jotai";
import type { ILocalAccount } from "@/types/Account";
import type { IGroup } from "@/types/Voice";
import { classifyError } from "@/shared/errors";

const mocks = vi.hoisted(() => {
  const groupJoinByCode = vi.fn();
  const groupsList = vi.fn();
  (globalThis as any).window = {
    api: { backend: { groupJoinByCode, groupsList } },
  };
  return {
    groupJoinByCode,
    groupsList,
    toast: {
      error: vi.fn(),
      info: vi.fn(),
      success: vi.fn(),
      warning: vi.fn(),
    },
    showFailureToast: vi.fn(),
    openGroupChat: vi.fn(),
  };
});

vi.mock("@renderer/i18n", () => ({ default: { t: (key: string) => key } }));
vi.mock("@renderer/utilities/toast", () => ({ toast: mocks.toast }));
vi.mock("./failures", () => ({ showFailureToast: mocks.showFailureToast }));
vi.mock("@renderer/features/friends/chatHandoff", () => ({
  openGroupChat: mocks.openGroupChat,
}));

import { groupsSettledForAtom } from "@renderer/features/friends/groups";
import { accountAtom, groupsAtom } from "@renderer/stores/atoms";
import {
  acceptGroupInvite,
  findGroupByCode,
  groupInviteReasonKey,
  isGroupLimitFailure,
  isMemberLimitFailure,
  joinGroupByCode,
} from "./groupJoin";

const store = getDefaultStore();
const translate = (key: string) => key;
const group = { _id: "a", name: "Group" } as IGroup;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.groupsList.mockResolvedValue([group]);
  store.set(accountAtom, {
    id: "account-1",
    type: "plain",
    nickname: "one",
    accessToken: "token",
  } as ILocalAccount);
  store.set(groupsSettledForAtom, "account-1");
  store.set(groupsAtom, []);
});

describe("joinGroupByCode", () => {
  it("welcomes a new member even when the list updates before the answer", async () => {
    mocks.groupJoinByCode.mockImplementation(async () => {
      store.set(groupsAtom, [group]);
      return group;
    });

    expect(await joinGroupByCode("CODE", translate)).toEqual({
      group,
      wasMember: false,
    });
    expect(mocks.toast.success).toHaveBeenCalledWith("groups.joined", {
      subject: "Group",
    });
    expect(mocks.openGroupChat).not.toHaveBeenCalled();
    expect(mocks.groupsList).toHaveBeenCalledTimes(1);
  });

  it("says the player is already in the group", async () => {
    store.set(groupsAtom, [group]);
    mocks.groupJoinByCode.mockResolvedValue(group);

    expect(await joinGroupByCode("CODE", translate)).toMatchObject({
      wasMember: true,
    });
    expect(mocks.toast.info).toHaveBeenCalledWith("groups.alreadyJoined", {
      subject: "Group",
    });
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(mocks.openGroupChat).toHaveBeenCalledWith("a");
  });

  it("opens a known group without asking the server", async () => {
    store.set(groupsAtom, [{ ...group, code: "NB7Q-2KX9" }]);

    expect(await joinGroupByCode("nb7q2kx9", translate)).toMatchObject({
      wasMember: true,
    });
    expect(mocks.groupJoinByCode).not.toHaveBeenCalled();
    expect(mocks.toast.info).toHaveBeenCalledTimes(1);
    expect(mocks.openGroupChat).toHaveBeenCalledWith("a");
  });

  it("asks for the list first when it is not known yet", async () => {
    store.set(groupsSettledForAtom, null);
    mocks.groupJoinByCode.mockResolvedValue(group);

    expect(await joinGroupByCode("CODE", translate)).toMatchObject({
      wasMember: true,
    });
  });

  it("reports a refusal and a failure", async () => {
    mocks.groupJoinByCode.mockResolvedValueOnce("group_full");
    expect(await joinGroupByCode("CODE", translate)).toBeNull();
    expect(mocks.toast.error).toHaveBeenCalledWith("groups.fullToast");

    mocks.groupJoinByCode.mockResolvedValueOnce(null);
    expect(await joinGroupByCode("CODE", translate)).toBeNull();
    expect(mocks.showFailureToast).toHaveBeenCalledTimes(1);
  });

  it("does not call the server without a session", async () => {
    store.set(accountAtom, undefined);

    expect(await joinGroupByCode("CODE", translate)).toBeNull();
    expect(mocks.groupJoinByCode).not.toHaveBeenCalled();
    expect(mocks.toast.error).toHaveBeenCalledTimes(1);
  });
});

describe("findGroupByCode", () => {
  it("ignores case and dashes and never matches an empty code", () => {
    const groups = [
      { ...group, code: "NB7Q-2KX9" },
      { ...group, code: "" },
    ];

    expect(findGroupByCode(groups, "nb7q-2kx9")).toBe(groups[0]);
    expect(findGroupByCode(groups, "RL4M-8PZ1")).toBeUndefined();
    expect(findGroupByCode(groups, "")).toBeUndefined();
    expect(findGroupByCode(groups, undefined)).toBeUndefined();
  });
});

describe("acceptGroupInvite", () => {
  const invite = { _id: "invite-1", group: { _id: "a" } };

  it("accepts an invite to a new group", () => {
    const emit = vi.fn();
    acceptGroupInvite({ emit }, invite, translate);

    expect(emit.mock.calls).toEqual([
      ["acceptGroupInvite", { inviteId: "invite-1" }],
    ]);
    expect(mocks.openGroupChat).not.toHaveBeenCalled();
  });

  it("drops an invite to a joined group and opens that group", () => {
    store.set(groupsAtom, [group]);
    const emit = vi.fn();
    acceptGroupInvite({ emit }, invite, translate);

    expect(emit.mock.calls).toEqual([
      ["declineGroupInvite", { inviteId: "invite-1" }],
    ]);
    expect(mocks.toast.info).toHaveBeenCalledWith("groups.alreadyJoined", {
      subject: "Group",
    });
    expect(mocks.openGroupChat).toHaveBeenCalledWith("a");
  });
});

describe("group failure texts", () => {
  it("recognises the owned groups limit in the server answer", () => {
    const refusal = (message: string) =>
      classifyError({
        message: "Request failed with status code 409",
        response: { status: 409, data: { message } },
      }).message;

    expect(isGroupLimitFailure(refusal("group_limit"))).toBe(true);
    expect(isGroupLimitFailure(refusal("code_generation_failed"))).toBe(false);
    expect(isGroupLimitFailure(undefined)).toBe(false);

    expect(isMemberLimitFailure(refusal("member_group_limit"))).toBe(true);
    expect(isGroupLimitFailure(refusal("member_group_limit"))).toBe(false);
    expect(isMemberLimitFailure(refusal("group_limit"))).toBe(false);
  });

  it("explains known invite refusals only", () => {
    expect(groupInviteReasonKey("banned")).toBe("groups.inviteBanned");
    expect(groupInviteReasonKey("unknown")).toBeNull();
    expect(groupInviteReasonKey(undefined)).toBeNull();
  });
});
