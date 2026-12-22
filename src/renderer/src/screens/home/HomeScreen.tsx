import { useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { AnimatePresence, LazyMotion, domAnimation, m } from "motion/react";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { LayoutGrid } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Hint } from "@renderer/components/Hint";
import { motionTransition } from "@/lib/motion";
import {
  selectedVersionAtom,
  versionsAtom,
  versionsLoadedAtom,
} from "@renderer/stores/atoms";
import { HomeHero } from "@renderer/features/instances/HomeHero";
import { InstanceLibrary } from "@renderer/features/instances/InstanceLibrary";
import { GroupDialog } from "@renderer/features/instances/GroupDialog";
import { TagsDialog } from "@renderer/features/instances/TagsDialog";
import { instanceKey } from "@renderer/features/instances/selectors";
import { useInstanceStatsSync } from "@renderer/features/instances/instanceStats";
import type { RunGameParams } from "@renderer/features/launch/types";
import { isSlotHidden, slotId } from "@renderer/features/layout/layout";
import {
  useLayout,
  useLayoutEditing,
} from "@renderer/features/layout/useLayout";
import { HomeLayoutBar } from "@renderer/features/layout/HomeLayoutBar";

const HERO_HEIGHT = 144;

function HeroPlaceholder() {
  const { t } = useTranslation();

  return (
    <section className="surface-lit flex h-full flex-col items-center justify-center gap-3 rounded-xl bg-surface-2 px-6 text-center">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-3 text-faint">
        <LayoutGrid className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col gap-1 text-center">
        <Hint
          content={t("home.noSelection.title")}
          variant="text"
          truncatedOnly
        >
          <p className="truncate text-base font-semibold text-foreground">
            {t("home.noSelection.title")}
          </p>
        </Hint>
        <Hint content={t("home.noSelection.hint")} variant="text" truncatedOnly>
          <p className="truncate text-sm text-muted-foreground">
            {t("home.noSelection.hint")}
          </p>
        </Hint>
      </div>
    </section>
  );
}

export function HomeScreen({
  runGame,
}: {
  runGame: (params: RunGameParams) => Promise<void>;
}) {
  const versions = useAtomValue(versionsAtom);
  const versionsLoaded = useAtomValue(versionsLoadedAtom);
  const selected = useAtomValue(selectedVersionAtom);
  const transition = motionTransition(useReducedMotionPreference());
  const [tagsEditor, setTagsEditor] = useState<{
    key: string;
    name: string;
  } | null>(null);
  const [newGroup, setNewGroup] = useState<{ memberKey?: string } | null>(null);

  useInstanceStatsSync(versions);

  const manageTags = (key: string, name: string) =>
    setTagsEditor({ key, name });

  const layout = useLayout();
  const editing = useLayoutEditing();
  const hasHero =
    (!versionsLoaded || versions.length > 0) &&
    !isSlotHidden(layout, slotId.home("hero"));
  const slotKey = !versionsLoaded
    ? "loading"
    : selected
      ? `hero:${instanceKey(selected)}`
      : "empty";

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {editing && versions.length > 0 && <HomeLayoutBar />}

      {hasHero && (
        <LazyMotion features={domAnimation}>
          <div
            data-home-hero
            style={{ height: HERO_HEIGHT }}
            className="relative shrink-0"
          >
            <AnimatePresence initial={false}>
              <m.div
                key={slotKey}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={transition}
                className="absolute inset-0"
              >
                {!versionsLoaded ? (
                  <Skeleton className="size-full rounded-xl" />
                ) : selected ? (
                  <HomeHero
                    instance={selected}
                    runGame={runGame}
                    onManageTags={manageTags}
                  />
                ) : (
                  <HeroPlaceholder />
                )}
              </m.div>
            </AnimatePresence>
          </div>
        </LazyMotion>
      )}

      <InstanceLibrary
        runGame={runGame}
        onManageTags={manageTags}
        onCreateGroup={(memberKey) => setNewGroup({ memberKey })}
      />

      {tagsEditor && (
        <TagsDialog
          instanceKey={tagsEditor.key}
          name={tagsEditor.name}
          onClose={() => setTagsEditor(null)}
        />
      )}

      {newGroup && (
        <GroupDialog
          memberKey={newGroup.memberKey}
          onClose={() => setNewGroup(null)}
        />
      )}
    </div>
  );
}
