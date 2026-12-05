import { useEffect, useRef, useState } from "react";
import { useAtomValue } from "jotai";
import { installActiveAtom, pathsAtom } from "@renderer/stores/atoms";
import { navigate } from "@renderer/navigation/navigate";
import { restoreFocusOrigin } from "@renderer/navigation/focusReturn";
import { clearLauncherTemp } from "@renderer/features/instances/launcherTemp";
import {
  clearNewInstanceRequest,
  newInstanceRequestAtom,
  type NewInstanceRequest,
} from "@renderer/features/instances/newInstance";
import { NewInstancePanel } from "@renderer/features/newInstance/NewInstancePanel";

function isSameEntry(a: NewInstanceRequest, b: NewInstanceRequest): boolean {
  return (
    a.source === b.source &&
    a.modpack === b.modpack &&
    a.catalogPack === b.catalogPack &&
    a.modrinthServer === b.modrinthServer
  );
}

export function NewInstanceScreen() {
  const paths = useAtomValue(pathsAtom);
  const request = useAtomValue(newInstanceRequestAtom);
  const isInstallActive = useAtomValue(installActiveAtom);
  const [entry, setEntry] = useState(0);
  const lastRequestRef = useRef(request);

  useEffect(() => {
    return () => restoreFocusOrigin();
  }, []);

  useEffect(() => {
    const last = lastRequestRef.current;
    lastRequestRef.current = request;
    if (isInstallActive || isSameEntry(last, request)) return;
    setEntry((value) => value + 1);
  }, [isInstallActive, request]);

  return (
    <NewInstancePanel
      key={entry}
      importFilePath={request.importFilePath}
      modpack={request.modpack}
      catalogPack={request.catalogPack}
      modrinthServer={request.modrinthServer}
      source={request.source}
      successCallback={request.onSuccess}
      closeModal={async () => {
        navigate({ name: "home" }, { force: true, replace: true });
        clearNewInstanceRequest();
        await clearLauncherTemp(paths.launcher);
      }}
    />
  );
}
