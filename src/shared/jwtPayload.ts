export function readUnverifiedJwtPayload<T extends object>(token: string): T {
  const segment = token.split(".")[1];
  if (!segment) throw new Error("The token has no payload");

  const binary = atob(segment.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("The token payload is not an object");
  }
  return payload as T;
}
