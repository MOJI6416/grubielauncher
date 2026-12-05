import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Activity, Loader2, X } from "@/components/icons";
import { IServer } from "@/types/ServersList";
import { toNbtSafeText } from "@/shared/nbtText";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ServerPingResult } from "../../../../main/utilities/serverPing";
import {
  MAX_SERVER_NAME,
  findDuplicateAddress,
  findDuplicateName,
  normalizeAddress,
  validateAddress,
} from "./serverList";
import { PingBars, formatPlayers } from "./ServerVisuals";
import { TexturesSelect } from "./ServerDetails";
import { stripMotd } from "./motd";
import { holdBusy } from "@renderer/utilities/busy";
import { Hint } from "@renderer/components/Hint";
import { showFailureToast } from "@renderer/utilities/failures";
import { useRedact } from "@renderer/features/streamer/streamerMode";

const api = window.api;

export function ServerEditor({
  servers,
  editIndex,
  onSubmit,
  onCancel,
}: {
  servers: IServer[];
  editIndex: number | null;
  onSubmit: (server: IServer) => void;
  onCancel: () => void;
}) {
  const source = editIndex === null ? undefined : servers[editIndex];
  const { t } = useTranslation();
  const redact = useRedact();

  const [name, setName] = useState(source?.name ?? "");
  const [address, setAddress] = useState(source?.ip ?? "");
  const [acceptTextures, setAcceptTextures] = useState<number | null>(
    source?.acceptTextures ?? null,
  );
  const [probe, setProbe] = useState<ServerPingResult | null>(null);
  const [isProbing, setIsProbing] = useState(false);
  const probingRef = useRef(false);

  const addressProblem = useMemo(() => validateAddress(address), [address]);

  const duplicateAddress = useMemo(
    () =>
      addressProblem === null &&
      findDuplicateAddress(servers, address, editIndex ?? undefined) >= 0,
    [servers, address, addressProblem, editIndex],
  );

  const duplicateName = useMemo(
    () =>
      findDuplicateName(servers, toNbtSafeText(name), editIndex ?? undefined) >=
      0,
    [servers, name, editIndex],
  );

  const trimmedName = toNbtSafeText(name).trim();
  const droppedNameCharacters = useMemo(() => {
    const found: string[] = [];
    for (const char of name) {
      if (toNbtSafeText(char) !== "" || found.includes(char)) continue;
      found.push(char);
    }
    return found;
  }, [name]);

  const nameProblem = !trimmedName
    ? t("servers.nameRequired")
    : trimmedName.length > MAX_SERVER_NAME
      ? t("servers.nameTooLong", { max: MAX_SERVER_NAME })
      : duplicateName
        ? t("servers.duplicateName")
        : undefined;

  const addressMessage = duplicateAddress
    ? t("servers.duplicateAddress")
    : addressProblem && addressProblem !== "empty"
      ? t(`servers.addressProblem.${addressProblem}`)
      : undefined;

  const title = editIndex === null ? t("servers.adding") : t("servers.editing");

  const canSubmit =
    !nameProblem && addressProblem === null && !duplicateAddress;

  const submit = () => {
    if (!canSubmit) return;

    onSubmit({
      ...(source ?? {}),
      name: trimmedName,
      ip: normalizeAddress(address),
      acceptTextures,
    });
  };

  const probeAddress = async () => {
    if (addressProblem !== null || probingRef.current) return;

    probingRef.current = true;
    const startedAt = Date.now();
    setIsProbing(true);
    setProbe(null);

    try {
      const result = await api.servers.ping(normalizeAddress(address));
      setProbe(result);
      if (result.online && !trimmedName && result.motd) {
        setName(
          toNbtSafeText(result.motd.split("\n")[0])
            .trim()
            .slice(0, MAX_SERVER_NAME),
        );
      }
    } catch (error) {
      showFailureToast(t("servers.testFailed"), error, {
        channels: ["servers:ping"],
      });
    } finally {
      await holdBusy(startedAt);
      probingRef.current = false;
      setIsProbing(false);
    }
  };

  const probeSummary = probe
    ? [
        stripMotd(probe.versionName),
        probe.players ? formatPlayers(probe.players) : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <header className="flex h-12 shrink-0 items-center gap-2 pr-2 pl-4">
        <Hint content={title} variant="text" truncatedOnly>
          <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
            {title}
          </h2>
        </Hint>
        <Hint content={t("common.cancel")}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("common.cancel")}
            onClick={onCancel}
          >
            <X />
          </Button>
        </Hint>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-3">
        <label className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t("servers.name")}
          </span>
          <Input
            autoFocus
            value={name}
            maxLength={MAX_SERVER_NAME + 8}
            onChange={(event) => setName(event.currentTarget.value)}
          />
          {nameProblem && trimmedName ? (
            <span className="text-xs text-destructive">{nameProblem}</span>
          ) : droppedNameCharacters.length > 0 ? (
            <span className="text-xs text-warning">
              {t("servers.nameUnsupported", {
                characters: droppedNameCharacters.join(" "),
              })}
            </span>
          ) : null}
        </label>

        <label className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t("servers.address")}
          </span>
          <div className="flex min-w-0 items-center gap-2">
            <Input
              value={address}
              className={cn("min-w-0 flex-1", redact.active && "streamer-mask")}
              placeholder="play.example.net:25565"
              onChange={(event) => {
                setAddress(event.currentTarget.value);
                setProbe(null);
              }}
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              disabled={addressProblem !== null || isProbing}
              onClick={() => void probeAddress()}
            >
              {isProbing ? <Loader2 className="animate-spin" /> : <Activity />}
              {t("servers.test")}
            </Button>
          </div>
          {addressMessage ? (
            <span className="text-xs text-destructive">{addressMessage}</span>
          ) : probe ? (
            probe.online ? (
              <span className="flex min-w-0 items-center gap-2 text-xs">
                <PingBars latencyMs={probe.latencyMs} className="shrink-0" />
                <span className="shrink-0 text-success">
                  {t("servers.statusOnline")}
                </span>
                {probe.latencyMs !== undefined && (
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {probe.latencyMs} {t("servers.ms")}
                  </span>
                )}
                {probeSummary && (
                  <Hint content={probeSummary} variant="text" truncatedOnly>
                    <span className="min-w-0 truncate text-muted-foreground tabular-nums">
                      {probeSummary}
                    </span>
                  </Hint>
                )}
              </span>
            ) : (
              <span className="text-xs text-destructive">
                {t("servers.testFailed")}
              </span>
            )
          ) : null}
        </label>

        <div className="flex h-8 min-w-0 items-center justify-between gap-4">
          <span className="min-w-0 truncate text-sm text-muted-foreground">
            {t("servers.resources")}
          </span>
          <TexturesSelect value={acceptTextures} onChange={setAcceptTextures} />
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-end gap-2 px-4 pb-3">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" variant="outline" disabled={!canSubmit}>
          {editIndex === null ? t("common.add") : t("common.save")}
        </Button>
      </footer>
    </form>
  );
}
