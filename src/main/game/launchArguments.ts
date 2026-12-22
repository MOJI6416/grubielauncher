const PLACEHOLDER = /\$\{(\w+)\}/g;

export function fillLaunchArgument(
  argument: string,
  values: Readonly<Record<string, string>>,
): string {
  return argument.replace(PLACEHOLDER, (placeholder, key: string) =>
    Object.hasOwn(values, key) ? values[key] : placeholder,
  );
}
