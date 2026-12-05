import type { TFunction } from "i18next";
import { Headphones, Users } from "@/components/icons";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Panel } from "@renderer/components/layout/Panel";
import type { GroupListEntry } from "./groupList";
import { VoiceRoomRow } from "./VoiceRooms";

export function GroupsOverview({
  voiceRooms,
  hasGroups,
  t,
}: {
  voiceRooms: GroupListEntry[];
  hasGroups: boolean;
  t: TFunction;
}) {
  if (voiceRooms.length === 0) {
    return (
      <Empty className="min-h-0 flex-1 rounded-xl bg-surface-2">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            {hasGroups ? <Headphones /> : <Users />}
          </EmptyMedia>
          <EmptyTitle>
            {hasGroups ? t("friends.pickGroup") : t("groups.noGroupsTitle")}
          </EmptyTitle>
          <EmptyDescription>
            {hasGroups
              ? t("friends.pickGroupHint")
              : t("groups.overview.noGroupsHint")}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Panel
        title={t("friends.hub.voice")}
        className="min-h-0 shrink"
        bodyClassName="overflow-y-auto px-2 pb-2"
      >
        {voiceRooms.map((entry) => (
          <VoiceRoomRow key={entry.group._id} entry={entry} t={t} />
        ))}
      </Panel>
    </div>
  );
}
