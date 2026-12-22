import type { RefObject } from "react";
import type { IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";

export interface DropDockTile {
  id: string;
  label: string;
  icon: IconComponent;
}

function Tile({ tile, isOver }: { tile: DropDockTile; isOver: boolean }) {
  return (
    <div
      data-drop-group={tile.id}
      data-drop-whole=""
      className={cn(
        "flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-body font-medium transition-colors",
        isOver
          ? "drop-over bg-primary text-primary-foreground"
          : "drop-ready bg-float-hover text-foreground",
      )}
    >
      <tile.icon className="size-4 shrink-0" />
      <Hint content={tile.label} variant="text" truncatedOnly>
        <span className="min-w-0 truncate">{tile.label}</span>
      </Hint>
    </div>
  );
}

export function DropDock({
  ref,
  title,
  groups,
  extra,
  overId,
}: {
  ref: RefObject<HTMLDivElement | null>;
  title: string;
  groups: DropDockTile[];
  extra: DropDockTile[];
  overId: string | undefined;
}) {
  return (
    <div
      ref={ref}
      data-drop-dock=""
      className="surface-glass absolute right-3 bottom-3 left-3 z-30 flex max-h-[45%] flex-col gap-2 overflow-y-auto rounded-xl p-2 animate-in fade-in-0 slide-in-from-bottom-2 duration-150"
    >
      {groups.length > 0 && (
        <>
          <p className="px-1 text-xs font-medium text-muted-foreground">
            {title}
          </p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
            {groups.map((tile) => (
              <Tile key={tile.id} tile={tile} isOver={tile.id === overId} />
            ))}
          </div>
        </>
      )}
      <div className="flex shrink-0 gap-2">
        {extra.map((tile) => (
          <Tile key={tile.id} tile={tile} isOver={tile.id === overId} />
        ))}
      </div>
    </div>
  );
}
