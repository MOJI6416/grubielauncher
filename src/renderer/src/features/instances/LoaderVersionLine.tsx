import { Hint } from "@renderer/components/Hint";

export function LoaderVersionLine({
  name,
  versionId,
  minecraftVersion,
}: {
  name: string;
  versionId?: string;
  minecraftVersion: string;
}) {
  return (
    <span className="flex min-w-0 items-baseline gap-1.5 text-sm">
      <span className="shrink-0 font-medium">{name}</span>
      <Hint content={versionId} variant="text" truncatedOnly>
        <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">
          {versionId ?? "—"}
        </span>
      </Hint>
      <span className="shrink-0 font-mono text-xs text-faint">
        · {minecraftVersion}
      </span>
    </span>
  );
}
