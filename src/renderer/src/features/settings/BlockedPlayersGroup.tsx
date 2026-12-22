import { useMemo } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Ban, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { PlayerHead } from "@renderer/features/accounts/AccountHead";
import {
  blockedUsersAtom,
  pendingBlocksAtom,
  unblockUser,
} from "@renderer/features/friends/blockedUsers";
import { SettingsGroup } from "./SettingsPrimitives";

export function BlockedPlayersGroup() {
  const { t } = useTranslation();
  const blocked = useAtomValue(blockedUsersAtom);
  const pending = useAtomValue(pendingBlocksAtom);
  const keys = useMemo(
    () => new Set((blocked ?? []).map((entry) => entry.user._id)),
    [blocked],
  );

  return (
    <SettingsGroup
      icon={Ban}
      entry="blockedPlayers"
      title={t("settings.blockedPlayers.title")}
      hint={t("settings.blockedPlayers.description")}
    >
      {!blocked || blocked.length === 0 ? (
        <p className="px-4 pb-3 text-xs text-faint">
          {t(
            blocked
              ? "settings.blockedPlayers.empty"
              : "settings.blockedPlayers.offline",
          )}
        </p>
      ) : (
        <RemovalList sourceKeys={keys}>
          {blocked.map(({ user }) => {
            const isPending = pending[user._id] !== undefined;
            return (
              <RemovalItem key={user._id} itemKey={user._id}>
                <div className="flex h-11 items-center gap-3 px-4">
                  <PlayerHead user={user} size={24} />
                  <Hint content={user.nickname} variant="text" truncatedOnly>
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {user.nickname}
                    </span>
                  </Hint>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    disabled={isPending}
                    onClick={() =>
                      unblockUser({ id: user._id, nickname: user.nickname })
                    }
                  >
                    {isPending && <Loader2 className="animate-spin" />}
                    {t("friends.block.undo")}
                  </Button>
                </div>
              </RemovalItem>
            );
          })}
        </RemovalList>
      )}
    </SettingsGroup>
  );
}
