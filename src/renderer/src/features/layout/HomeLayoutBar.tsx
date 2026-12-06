import { useTranslation } from "react-i18next";
import { LayoutTemplate } from "@/components/icons";
import { Hint } from "@renderer/components/Hint";
import { HOME_BLOCKS, isSlotHidden, slotId } from "./layout";
import { setSlotVisible, useLayout } from "./useLayout";
import { SlotItem } from "./SlotItem";

export function HomeLayoutBar() {
  const { t } = useTranslation();
  const layout = useLayout();
  const isHeroHidden = isSlotHidden(layout, slotId.home("hero"));
  const title = t("layout.home.rowTitle");

  return (
    <div className="surface-lit flex h-12 shrink-0 items-center gap-3 rounded-xl bg-surface-2 pr-1.5 pl-4">
      <LayoutTemplate className="size-4 shrink-0 text-muted-foreground" />
      <Hint content={title} variant="text" truncatedOnly>
        <span className="min-w-0 truncate text-sm font-semibold">{title}</span>
      </Hint>
      <div className="ml-auto grid w-full max-w-160 shrink grid-cols-3 gap-1.5">
        {HOME_BLOCKS.map((block) => {
          const id = slotId.home(block);
          const hidden = isSlotHidden(layout, id);
          const label = t(`layout.home.${block}`);

          return (
            <SlotItem
              key={block}
              label={label}
              hidden={hidden}
              disabled={block !== "hero" && isHeroHidden}
              disabledReason={t("layout.home.needsHero")}
              onToggle={() => setSlotVisible(id, label, hidden)}
              className="bg-surface-3"
            />
          );
        })}
      </div>
    </div>
  );
}
