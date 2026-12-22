const LONE_SURROGATE = /\p{Surrogate}/gu;

export function toNbtSafeText(value: string): string {
  if (!value) return "";

  return value.replace(LONE_SURROGATE, "");
}

export function cutNbtText(value: string, maxLength: number): string {
  return toNbtSafeText(value.trim().slice(0, maxLength)).trim();
}
