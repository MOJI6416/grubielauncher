import { SOUNDS, type SoundId } from "./catalog";

export const CONTROL_SELECTOR = [
  "[data-sound]",
  "button",
  "a[href]",
  "summary",
  "[role=button]",
  "[role=link]",
  "[role=menuitem]",
  "[role=menuitemcheckbox]",
  "[role=menuitemradio]",
  "[role=switch]",
  "[role=checkbox]",
  "[role=radio]",
  "[role=tab]",
  "[role=option]",
].join(",");

export interface ControlFacts {
  sound: string | null;
  role: string | null;
  slot: string | null;
  variant: string | null;
  checked: boolean;
  selected: boolean;
  current: boolean;
  navRow: boolean;
  opensLayer: boolean;
  disabled: boolean;
}

const TOGGLE_ROLES = new Set(["switch", "checkbox", "menuitemcheckbox"]);
const CHOICE_ROLES = new Set(["tab", "radio", "menuitemradio", "option"]);
const LOUD_VARIANTS = new Set(["default", "destructive"]);
const LAYER_POPUPS = new Set(["menu", "listbox", "true"]);

export function readControl(element: Element): ControlFacts {
  const read = (name: string) => element.getAttribute(name);
  return {
    sound: read("data-sound"),
    role: read("role"),
    slot: read("data-slot"),
    variant: read("data-variant"),
    checked: read("aria-checked") === "true",
    selected: read("aria-selected") === "true",
    current: read("aria-current") === "page",
    navRow: element.hasAttribute("data-nav-row"),
    opensLayer: LAYER_POPUPS.has(read("aria-haspopup") ?? ""),
    disabled: read("aria-disabled") === "true",
  };
}

function isSoundId(value: string): value is SoundId {
  return Object.hasOwn(SOUNDS, value);
}

export function controlSound(facts: ControlFacts): SoundId | null {
  const { sound, role, slot, variant } = facts;
  if (facts.disabled) return null;
  if (sound !== null) return isSoundId(sound) ? sound : null;
  if (role && TOGGLE_ROLES.has(role)) {
    return facts.checked ? "toggle-off" : "toggle-on";
  }
  if (role && CHOICE_ROLES.has(role)) {
    return facts.selected || facts.checked ? null : "tab";
  }
  if (facts.navRow) return facts.current ? null : "nav";
  if (facts.opensLayer || slot === "dialog-close") return null;
  if (slot === "button" && variant && LOUD_VARIANTS.has(variant)) {
    return "press";
  }
  return "tap";
}

export function playsOnPress(facts: ControlFacts): boolean {
  return facts.slot === "tabs-trigger";
}

export function playsOnRelease(facts: ControlFacts): boolean {
  return facts.role === "option";
}
