import { atom, getDefaultStore } from "jotai";

export const connectionsRequestedAtom = atom(false);

export function requestConnections(): void {
  getDefaultStore().set(connectionsRequestedAtom, true);
}
