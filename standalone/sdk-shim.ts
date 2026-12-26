// Standalone (Render) shim for @hatch/space-sdk/client — only the
// surface FreightLife uses. Actions POST to ./actions on our own
// server (standalone/server.mjs), same wire shape as Muse.
import { QueryClient } from "@tanstack/react-query";

export const spaceQueryClient = new QueryClient();

export function useSpaceViewer() {
  return null; // no Muse viewer on the standalone deploy
}

export type ApiRequest<T> = T;
export type ApiResponse<T> = T;

let roomToken = "";
let roomClientId = "";

export function createActionClient<TActions>() {
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string") return undefined;
        return async (args: unknown) => {
          const payload = { ...((args as object) ?? {}) } as Record<string, unknown>;
          if (roomToken && !payload.token) payload.token = roomToken;
          if (roomClientId && !payload.clientId) {
            payload.clientId = roomClientId;
          }
          const res = await fetch("./actions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: prop, args: payload }),
          });
          if (!res.ok) throw new Error(`Action ${prop} failed (${res.status})`);
          const data = (await res.json()) as { result?: unknown; error?: string };
          if (data.error) throw new Error(data.error);
          const result = data.result as
            { token?: string; playerId?: string } | undefined;
          if (result?.token) roomToken = result.token;
          if (result?.playerId) roomClientId = result.playerId;
          return data.result;
        };
      },
    },
  ) as {
    [K in keyof TActions]: TActions[K] extends { request: infer R; response: infer S }
      ? (args: R) => Promise<S>
      : (args: never) => Promise<unknown>;
  };
}
