import { atom, getDefaultStore } from "jotai";
import i18n from "@renderer/i18n";
import { accountIdentity } from "@renderer/features/accounts/identity";
import {
  accountAtom,
  groupInvitesAtom,
  groupsAtom,
  groupsLoadFailedAtom,
} from "@renderer/stores/atoms";
import { toast } from "@renderer/utilities/toast";
import { dropJoinedInvites, lostGroups } from "./groupChanges";
import { keepKnownGroups } from "./groupUnreads";

const api = window.api;

export const groupsSettledForAtom = atom<string | null>(null);

const expectedLosses = new Set<string>();
let lastRequest = 0;
let appliedRequest = 0;

export function expectGroupLoss(groupId: string): () => void {
  expectedLosses.add(groupId);
  return () => {
    expectedLosses.delete(groupId);
  };
}

export async function loadGroups(): Promise<boolean> {
  const store = getDefaultStore();
  const account = store.get(accountAtom);
  const token = account?.accessToken;

  if (!account || !token) {
    store.set(groupsAtom, []);
    store.set(groupsLoadFailedAtom, false);
    return true;
  }

  lastRequest += 1;
  const request = lastRequest;
  const identity = accountIdentity(account);
  const groups = await api.backend.groupsList(token);

  const current = store.get(accountAtom);
  if (!current || accountIdentity(current) !== identity) return true;
  if (request < appliedRequest) return true;

  if (!groups) {
    store.set(groupsLoadFailedAtom, true);
    store.set(groupsSettledForAtom, identity);
    return false;
  }

  appliedRequest = request;

  const lost =
    store.get(groupsSettledForAtom) === identity
      ? lostGroups(store.get(groupsAtom), groups, expectedLosses)
      : [];

  store.set(groupsLoadFailedAtom, false);
  store.set(groupsAtom, groups);
  store.set(groupsSettledForAtom, identity);
  store.set(groupInvitesAtom, (invites) => dropJoinedInvites(invites, groups));

  const known = new Set(groups.map((group) => group._id));
  keepKnownGroups(known);
  for (const id of expectedLosses) {
    if (!known.has(id)) expectedLosses.delete(id);
  }

  for (const group of lost) {
    toast.dismiss(`group:${group._id}`);
    toast.dismiss(`mention:${group._id}`);
    toast.warning(i18n.t("groups.lost"), {
      subject: group.name,
      description: i18n.t("groups.lostHint"),
    });
  }

  return true;
}
