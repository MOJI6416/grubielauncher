export function questionAnswer(
  options: string[],
  picked: string[],
  free: string,
): string {
  return [options.filter((option) => picked.includes(option)).join(", "), free.trim()]
    .filter(Boolean)
    .join("; ");
}
