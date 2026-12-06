import type { TFunction } from "i18next";
import { Headphones } from "@/components/icons";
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
  t,
}: {
  voiceRooms: GroupListEntry[];
  t: TFunction;
}) {
  if (voiceRooms.length === 0) {
    return (
      <Empty className="surface-lit min-h-0 flex-1 rounded-xl bg-surface-2">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Headphones />
          </EmptyMedia>
          <EmptyTitle>{t("friends.pickGroup")}</EmptyTitle>
          <EmptyDescription>{t("friends.pickGroupHint")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Panel
        icon={Headphones}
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
