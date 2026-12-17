import { Suspense } from "react";
import { useAtomValue } from "jotai";
import {
  dismissWhatsNew,
  whatsNewAtom,
} from "@renderer/features/whatsNew/whatsNewStore";
import { lazyWithPreload } from "@renderer/utilities/lazyPreload";

const LazyWhatsNewModal = lazyWithPreload(() =>
  import("@renderer/components/WhatsNewModal").then((module) => ({
    default: module.WhatsNewModal,
  })),
);

export function WhatsNewHost() {
  const whatsNew = useAtomValue(whatsNewAtom);

  if (!whatsNew) return null;

  return (
    <Suspense fallback={null}>
      <LazyWhatsNewModal
        release={whatsNew.release}
        version={whatsNew.version}
        skipped={whatsNew.skipped ?? 0}
        onClose={() => void dismissWhatsNew()}
      />
    </Suspense>
  );
}
