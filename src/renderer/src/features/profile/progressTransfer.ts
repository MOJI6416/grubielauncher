import type { ILocalAccount } from "@/types/Account";
import {
  accountIdentity,
  accountSubject,
} from "@renderer/features/accounts/identity";

export function transferCandidates(
  accounts: ILocalAccount[] | null | undefined,
  selected: ILocalAccount | null | undefined,
): ILocalAccount[] {
  if (!selected) return [];

  const ownSubject = accountSubject(selected);
  const ownIdentity = accountIdentity(selected);
  const seen = new Set<string>();

  return (accounts ?? []).filter((account) => {
    const subject = accountSubject(account);
    if (!account.accessToken || !subject) return false;
    if (subject === ownSubject || accountIdentity(account) === ownIdentity) {
      return false;
    }
    if (seen.has(subject)) return false;
    seen.add(subject);
    return true;
  });
}
