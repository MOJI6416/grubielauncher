export type InstanceTab =
  | "overview"
  | "modpack"
  | "content"
  | "worlds"
  | "servers"
  | "server"
  | "configs"
  | "settings"
  | "arguments"
  | "statistics"
  | "logs"
  | "bisect";

export type ProfileTab =
  | "achievements"
  | "leaderboard"
  | "modpacks"
  | "skins"
  | "themes";

export type PeopleSection = "friends" | "groups" | "requests" | "together";

export type WardrobeView = "catalog";

export type AgentView = "providers";

export type Route =
  | { name: "home" }
  | { name: "instance"; id: string; tab?: InstanceTab }
  | { name: "chunks"; id: string; world: string }
  | {
      name: "instance-new";
      importPath?: string;
      shareCode?: string;
      modpackId?: string;
    }
  | { name: "people"; section?: PeopleSection; peerId?: string }
  | { name: "news" }
  | { name: "agent"; chatId?: string; view?: AgentView }
  | { name: "profile"; userId: string; tab?: ProfileTab }
  | { name: "wardrobe"; view?: WardrobeView }
  | { name: "accounts" }
  | { name: "catalog" }
  | { name: "screenshots"; instance?: string }
  | { name: "settings"; section?: string; view?: string };

export type RouteName = Route["name"];

export function routeKey(route: Route): string {
  switch (route.name) {
    case "instance":
      return route.tab
        ? `instance:${route.id}:${route.tab}`
        : `instance:${route.id}`;
    case "chunks":
      return `chunks:${route.id}:${route.world}`;
    case "instance-new":
      return [
        "instance-new",
        route.importPath ?? "",
        route.shareCode ?? "",
        route.modpackId ?? "",
      ].join(":");
    case "people":
      return ["people", route.section ?? "", route.peerId ?? ""].join(":");
    case "profile":
      return route.tab
        ? `profile:${route.userId}:${route.tab}`
        : `profile:${route.userId}`;
    case "settings":
      return ["settings", route.section, route.view].filter(Boolean).join(":");
    case "wardrobe":
      return route.view ? `wardrobe:${route.view}` : "wardrobe";
    case "agent":
      return ["agent", route.chatId, route.view].filter(Boolean).join(":");
    default:
      return route.name;
  }
}

export function isSameRoute(a: Route, b: Route): boolean {
  return routeKey(a) === routeKey(b);
}

export function screenKey(route: Route): string {
  switch (route.name) {
    case "instance":
      return `instance:${route.id}`;
    case "chunks":
      return `chunks:${route.id}:${route.world}`;
    case "profile":
      return `profile:${route.userId}`;
    default:
      return route.name;
  }
}
