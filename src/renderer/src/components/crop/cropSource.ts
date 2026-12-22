export function pickImageFile(
  files: Iterable<File> | null | undefined,
): File | undefined {
  const list = [...(files ?? [])];
  return list.find((file) => file.type.startsWith("image/")) ?? list[0];
}
