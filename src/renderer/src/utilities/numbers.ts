import i18n from "@renderer/i18n";

export function playerLocale(): string {
  return i18n.resolvedLanguage || i18n.language || "en";
}

const numberFormatters = new Map<string, Intl.NumberFormat>();

function numberFormatter(
  lang: string,
  options?: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const key = options ? `${lang}|${JSON.stringify(options)}` : lang;
  let formatter = numberFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(lang, options);
    numberFormatters.set(key, formatter);
  }
  return formatter;
}

export function formatNumber(
  value: number,
  lang: string = playerLocale(),
  options?: Intl.NumberFormatOptions,
): string {
  try {
    return numberFormatter(lang || "en", options).format(value);
  } catch {
    return String(value);
  }
}

export function formatCompactNumber(
  value: number | undefined | null,
  lang: string = playerLocale(),
): string | null {
  if (value == null || !Number.isFinite(value) || value < 0) return null;

  return formatNumber(value, lang, {
    notation: "compact",
    maximumFractionDigits: 1,
  });
}
