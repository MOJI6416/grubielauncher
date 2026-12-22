const TRUSTED_LINK_HOSTS = ["grubielauncher.com"];

export const LINK_PATTERN = /(https?:\/\/[^\s]+)/gi;

function isTrustedHost(host: string) {
  return TRUSTED_LINK_HOSTS.some(
    (trusted) => host === trusted || host.endsWith(`.${trusted}`),
  );
}

export function isTrustedLink(rawUrl: string) {
  try {
    return isTrustedHost(new URL(rawUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isTrustedImageUrl(rawUrl: string) {
  try {
    const url = new URL(rawUrl);
    return (
      url.protocol === "https:" && isTrustedHost(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}
