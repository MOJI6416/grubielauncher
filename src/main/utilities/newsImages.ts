import { session } from "electron";

export const NEWS_IMAGE_URLS = [
  "*://*.minecraft.net/*",
  "*://minecraft.net/*",
];

export function withoutElectronAgent(userAgent: string): string {
  return userAgent.replace(/\s*Electron\/\S+/i, "");
}

export function setupNewsImageRequests() {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: NEWS_IMAGE_URLS },
    (details, callback) => {
      const requestHeaders = { ...details.requestHeaders };
      for (const key of Object.keys(requestHeaders)) {
        if (key.toLowerCase() === "user-agent") {
          requestHeaders[key] = withoutElectronAgent(requestHeaders[key]);
        }
      }
      callback({ requestHeaders });
    },
  );
}
