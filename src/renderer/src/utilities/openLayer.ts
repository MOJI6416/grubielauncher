const LAYERS = [
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
  '[role="menu"][data-state="open"]',
  '[role="listbox"][data-state="open"]',
].join(", ");

const WINDOWS = '[data-slot="dialog-content"][data-state="open"]';

const CONTROLS = 'button, a[href], input, textarea, select, [role="switch"]';

export function hasOpenLayerOver(root: Element | null): boolean {
  return [...document.querySelectorAll(LAYERS)].some(
    (layer) => !root || !layer.contains(root),
  );
}

export function hasOpenWindow(): boolean {
  return document.querySelector(WINDOWS) !== null;
}

export function isInnerControl(event: {
  target: EventTarget | null;
  currentTarget: EventTarget | null;
}): boolean {
  const { target, currentTarget } = event;
  return (
    target !== currentTarget &&
    target instanceof Element &&
    target.closest(CONTROLS) !== null
  );
}
