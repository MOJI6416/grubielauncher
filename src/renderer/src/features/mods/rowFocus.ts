export function isRowFocused(
  list: Element | null,
  active: Element | null,
): boolean {
  if (!list || !active || !list.contains(active)) return false;
  return active === list || active.getAttribute("role") === "option";
}
