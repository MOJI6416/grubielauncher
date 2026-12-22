import { useTranslation } from "react-i18next";
import { MicOff, UserX, Volume2, VolumeX } from "@/components/icons";
import {
  AccountHead,
  type HeadFace,
} from "@renderer/features/accounts/AccountHead";
import { Hint } from "@renderer/components/Hint";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import type { IVoiceParticipantState } from "@/types/Voice";
import {
  volumePercent,
  type RosterMode,
} from "@renderer/features/voice/participants";
import {
  voiceSetParticipantMuted,
  voiceSetParticipantVolume,
} from "@renderer/utilities/voiceClient";

export function VoiceParticipantChip({
  participant,
  face,
  canKick,
  mode = "full",
  className,
  onKick,
}: {
  participant: IVoiceParticipantState;
  face: HeadFace;
  canKick: boolean;
  mode?: RosterMode;
  className?: string;
  onKick: () => void;
}) {
  const { t } = useTranslation();
  const isSilent = participant.isMuted || participant.isLocallyMuted;
  const isSpeaking = participant.isSpeaking && !isSilent;

  const status = participant.isBlocked
    ? t("friends.block.badge")
    : participant.isLocallyMuted
    ? t("voice.mutedForYou")
    : participant.isMuted
      ? t("voice.mutedMic")
      : participant.isLocal
        ? t("voice.you")
        : participant.volume !== 1
          ? `${volumePercent(participant.volume)}%`
          : t("voice.listening");

  const isFace = mode === "face";
  const isFull = mode === "full";
  const summary = `${participant.name} · ${status}`;

  const body = (
    <>
      <span className="relative shrink-0">
        <AccountHead
          account={face}
          size={isFull ? 28 : isFace ? 24 : 18}
          className={cn(isSpeaking && "ring-2 ring-success")}
        />
        {isSilent && (
          <span
            className={cn(
              "absolute -right-1 -bottom-1 flex items-center justify-center rounded-full bg-surface-3 ring-2 ring-card",
              isFull ? "size-3.5" : "size-3",
            )}
          >
            {participant.isLocallyMuted ? (
              <VolumeX className="size-2 text-destructive" />
            ) : (
              <MicOff className="size-2 text-muted-foreground" />
            )}
          </span>
        )}
      </span>

      {!isFace && (
        <span className="min-w-0 flex-1 text-left">
          <Hint content={summary} variant="text">
            <span
              className={cn(
                "block truncate text-xs leading-4",
                isSpeaking ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {participant.name}
            </span>
          </Hint>
          {isFull && (
            <Hint content={status} variant="text" truncatedOnly>
              <span className="block truncate text-xs text-faint">
                {status}
              </span>
            </Hint>
          )}
        </span>
      )}
    </>
  );

  const shell = cn(
    "flex items-center rounded-lg border transition-colors",
    isFace && "size-8 shrink-0 justify-center",
    mode === "name" && "h-6.5 min-w-0 gap-1.5 rounded-md px-1.5",
    isFull && "h-11 max-w-44 min-w-0 flex-1 basis-0 gap-2 px-1.5",
    isSpeaking
      ? "border-success/40 bg-success/10"
      : "border-transparent bg-surface-2",
    className,
  );

  if (participant.isLocal) {
    return (
      <Hint content={isFace ? summary : undefined}>
        <span className={shell}>{body}</span>
      </Hint>
    );
  }

  return (
    <Popover>
      <Hint content={isFace ? summary : undefined}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              shell,
              "outline-none hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring",
            )}
            aria-label={participant.name}
          >
            {body}
          </button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent
        align="start"
        side="top"
        className="w-min max-w-80 min-w-60 p-2"
      >
        <Hint content={participant.name} variant="text" truncatedOnly>
          <p className="mb-2 truncate px-1 text-sm font-medium">
            {participant.name}
          </p>
        </Hint>

        <div className="rounded-lg bg-surface-2 p-2">
          <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Volume2 className="size-3.5" />
              {t("voice.volume")}
            </span>
            <span className="tabular-nums">
              {volumePercent(participant.volume)}%
            </span>
          </div>
          <Slider
            value={[volumePercent(participant.volume)]}
            max={200}
            step={5}
            disabled={participant.isLocallyMuted}
            onValueChange={(value) =>
              voiceSetParticipantVolume(
                participant.identity,
                (value[0] ?? 100) / 100,
              )
            }
          />
        </div>

        <Button
          size="sm"
          variant="ghost"
          className="mt-1 h-8 w-full justify-start bg-transparent"
          disabled={participant.isBlocked}
          onClick={() =>
            voiceSetParticipantMuted(
              participant.identity,
              !participant.isLocallyMuted,
            )
          }
        >
          {participant.isLocallyMuted ? (
            <Volume2 className="size-3.5" />
          ) : (
            <VolumeX className="size-3.5" />
          )}
          {participant.isLocallyMuted
            ? t("voice.unmuteForYou")
            : t("voice.muteForYou")}
        </Button>

        {canKick && (
          <Button
            size="sm"
            variant="ghost"
            className="h-8 w-full justify-start text-destructive hover:text-destructive bg-transparent"
            onClick={onKick}
          >
            <UserX className="size-3.5" />
            {t("voice.kick")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
