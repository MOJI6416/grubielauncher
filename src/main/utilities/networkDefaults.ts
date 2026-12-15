import net from "node:net";

// Node tries a host's addresses one after another (IPv4, IPv6, …) and gives
// each attempt 250 ms by default before moving on. A player far from a server
// or on a slow line never connects in 250 ms, and where IPv6 is unreachable
// every request then fails within a fraction of a second as
// "connect ETIMEDOUT <v4>; connect ENETUNREACH <v6>" — LittleSkin's sign-in
// from Morocco never once got through (GRB-S52D-E6CH). Each attempt gets 2.5 s
// instead; a reachable address still answers as fast as before.
export const CONNECT_ATTEMPT_TIMEOUT_MS = 2500;

export function applyNetworkDefaults(): void {
  try {
    net.setDefaultAutoSelectFamilyAttemptTimeout(CONNECT_ATTEMPT_TIMEOUT_MS);
  } catch (error) {
    console.warn("[net] could not widen the connect attempt timeout", error);
  }
}

applyNetworkDefaults();
