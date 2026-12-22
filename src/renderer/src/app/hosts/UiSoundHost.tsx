import { useEffect } from "react";
import { useAtomValue } from "jotai";
import { settingsAtom } from "@renderer/stores/atoms";
import {
  playSound,
  playSoundUnlessOther,
  wakeSounds,
  warmUpSounds,
} from "@renderer/utilities/sound";
import {
  CONTROL_SELECTOR,
  controlSound,
  playsOnPress,
  playsOnRelease,
  readControl,
  type ControlFacts,
} from "@renderer/utilities/sound/controls";

const WARM_UP_TIMEOUT_MS = 4000;
const DIALOG = "[data-slot=dialog-content], [cmdk-dialog]";
const MENU = [
  "[data-slot=dropdown-menu-content]",
  "[data-slot=context-menu-content]",
  "[data-slot=select-content]",
  "[data-slot=popover-content]",
].join(",");

function controlOf(event: Event): Element | null {
  return event.target instanceof Element
    ? event.target.closest(CONTROL_SELECTOR)
    : null;
}

function isPlayerInput(event: Event): boolean {
  return (
    event.isTrusted || document.documentElement.dataset.input === "gamepad"
  );
}

function within(node: Node, selector: string): Element | null {
  if (!(node instanceof Element)) return null;
  return node.matches(selector) ? node : node.querySelector(selector);
}

function listenToControls(): () => void {
  let pressed: { control: Element; facts: ControlFacts } | null = null;

  const play = (facts: ControlFacts) => {
    const sound = controlSound(facts);
    if (sound) playSoundUnlessOther(sound);
  };

  const onPointerDown = (event: PointerEvent) => {
    wakeSounds();
    const control = event.button === 0 ? controlOf(event) : null;
    pressed = control ? { control, facts: readControl(control) } : null;
    if (pressed && playsOnPress(pressed.facts)) play(pressed.facts);
  };

  const onPointerUp = (event: PointerEvent) => {
    const control = event.button === 0 ? controlOf(event) : null;
    if (!control) return;
    const facts = readControl(control);
    if (playsOnRelease(facts)) play(facts);
  };

  const onClick = (event: MouseEvent) => {
    if (!isPlayerInput(event)) return;
    const control = controlOf(event);
    if (!control) return;
    const byPointer = event.detail > 0;
    const facts =
      byPointer && pressed?.control === control
        ? pressed.facts
        : readControl(control);
    pressed = null;
    if (byPointer && (playsOnPress(facts) || playsOnRelease(facts))) return;
    play(facts);
  };

  const onDrop = (event: DragEvent) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    setTimeout(() => {
      if (event.defaultPrevented) playSoundUnlessOther("drop");
    });
  };

  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", onPointerUp, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("drop", onDrop, true);
  return () => {
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("pointerup", onPointerUp, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("drop", onDrop, true);
  };
}

function listenToLayers(): () => void {
  const closing = new MutationObserver((changes) => {
    for (const { target } of changes) {
      if (!(target instanceof HTMLElement)) continue;
      if (target.dataset.state === "closed") playSound("close");
    }
  });
  const layers = new MutationObserver((changes) => {
    for (const { addedNodes } of changes) {
      for (const node of addedNodes) {
        const dialog = within(node, DIALOG);
        if (dialog) {
          playSound("open");
          closing.observe(dialog, { attributeFilter: ["data-state"] });
        } else if (within(node, MENU)) {
          playSound("tap");
        }
      }
    }
  });
  layers.observe(document.body, { childList: true });
  return () => {
    layers.disconnect();
    closing.disconnect();
  };
}

export function UiSoundHost() {
  const { sounds, soundInterface, soundSet } = useAtomValue(settingsAtom);
  const enabled = sounds && soundInterface;

  useEffect(() => {
    if (!enabled) return;
    const stopControls = listenToControls();
    const stopLayers = listenToLayers();
    return () => {
      stopControls();
      stopLayers();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const idle = requestIdleCallback(() => warmUpSounds(), {
      timeout: WARM_UP_TIMEOUT_MS,
    });
    return () => cancelIdleCallback(idle);
  }, [enabled, soundSet]);

  return null;
}
