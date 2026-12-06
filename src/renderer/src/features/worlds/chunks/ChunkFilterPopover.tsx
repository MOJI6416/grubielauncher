import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Filter } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import {
  CHUNK_FILTER_KINDS,
  ChunkFilter,
  ChunkFilterKind,
  ChunkFilterValues,
  DEFAULT_FILTER_VALUES,
  filterNeedsValue,
  normalizeFilterValues,
} from "./chunkFilters";
import { SelectMode } from "./chunkSelection";

const MODES: SelectMode[] = ["replace", "add", "subtract"];

export function ChunkFilterPopover({
  disabled,
  worldDataVersion,
  spawn,
  onApply,
}: {
  disabled: boolean;
  worldDataVersion: number | null;
  spawn: { x: number; z: number } | null;
  onApply: (filter: ChunkFilter, mode: SelectMode) => number;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ChunkFilterKind>("unvisited");
  const [mode, setMode] = useState<SelectMode>("replace");
  const [values, setValues] = useState<ChunkFilterValues>({
    ...DEFAULT_FILTER_VALUES,
    dataVersion: worldDataVersion ?? 0,
    centerX: spawn?.x ?? 0,
    centerZ: spawn?.z ?? 0,
  });
  const [matched, setMatched] = useState<number | null>(null);

  const valueKey = filterNeedsValue(kind);

  const update = (key: keyof ChunkFilterValues, raw: string) => {
    setMatched(null);
    setValues((previous) => ({ ...previous, [key]: Number(raw) }));
  };

  const apply = () => {
    const normalized = normalizeFilterValues(values);
    const count = onApply(
      { ...normalized, kind, now: Math.floor(Date.now() / 1000) },
      mode,
    );
    setValues(normalized);
    setMatched(count);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) return;
        setMatched(null);
        if (worldDataVersion) {
          setValues((previous) =>
            previous.dataVersion > 0
              ? previous
              : { ...previous, dataVersion: worldDataVersion },
          );
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          aria-label={t("worldChunks.filter.title")}
        >
          <Filter />
          {t("worldChunks.filter.button")}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-max max-w-md min-w-80 p-3">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label className="text-body">{t("worldChunks.filter.kind")}</Label>
            <Select
              value={kind}
              onValueChange={(next) => {
                setKind(next as ChunkFilterKind);
                setMatched(null);
              }}
            >
              <SelectTrigger size="sm" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CHUNK_FILTER_KINDS.map((entry) => (
                  <SelectItem key={entry} value={entry}>
                    {t(`worldChunks.filter.kinds.${entry}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground contain-inline-size">
              {t(`worldChunks.filter.hints.${kind}`)}
            </p>
          </div>

          {valueKey && (
            <div className="flex flex-col gap-1.5">
              <Label className="text-body" htmlFor={`chunk-filter-${valueKey}`}>
                {t(`worldChunks.filter.values.${valueKey}`)}
              </Label>
              <Input
                id={`chunk-filter-${valueKey}`}
                type="number"
                min={0}
                className="h-8 text-body tabular-nums"
                value={values[valueKey]}
                onChange={(event) => update(valueKey, event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") apply();
                }}
              />
            </div>
          )}

          {kind === "fartherThan" && (
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1.5">
                <Label className="text-body" htmlFor="chunk-filter-center-x">
                  {t("worldChunks.filter.values.centerX")}
                </Label>
                <Input
                  id="chunk-filter-center-x"
                  type="number"
                  className="h-8 text-body tabular-nums"
                  value={values.centerX}
                  onChange={(event) => update("centerX", event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label className="text-body" htmlFor="chunk-filter-center-z">
                  {t("worldChunks.filter.values.centerZ")}
                </Label>
                <Input
                  id="chunk-filter-center-z"
                  type="number"
                  className="h-8 text-body tabular-nums"
                  value={values.centerZ}
                  onChange={(event) => update("centerZ", event.target.value)}
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label className="text-body">{t("worldChunks.filter.mode")}</Label>
            <SegmentedControl
              value={mode}
              stretch
              ariaLabel={t("worldChunks.filter.mode")}
              options={MODES.map((entry) => ({
                value: entry,
                label: t(`worldChunks.filter.modes.${entry}`),
              }))}
              onChange={setMode}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="flex-1 text-xs text-faint contain-inline-size">
              {matched === null
                ? t("worldChunks.filter.scannedOnly")
                : t("worldChunks.filter.matched", { count: matched })}
            </span>
            <Button size="sm" onClick={apply}>
              {t("worldChunks.filter.apply")}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
