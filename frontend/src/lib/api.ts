import { keepPlayerKey, playerKey } from "./phone";
import { API, IS_APP } from "./site";

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

/** Calls our own API. Failures always carry a code that `errors.*` can translate. */
export async function api<T>(path: string, body?: unknown, method?: string): Promise<T> {
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (IS_APP) {
    const key = await playerKey();
    if (key) headers.set("Authorization", `Bearer ${key}`);
  }
  let reply: Response;
  try {
    reply = await fetch(`${API}/api${path}`, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers,
      signal: AbortSignal.timeout(PATIENCE),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("offline", 0);
  }
  // A new player, another one after signing in, or nobody after signing out.
  const next = IS_APP ? reply.headers.get("X-Rahal-Player") : null;
  if (next !== null) await keepPlayerKey(next);
  if (reply.ok) return (reply.status === 204 ? undefined : await reply.json()) as T;
  const detail = await reply.json().then(
    (j) => j.detail,
    () => null,
  );
  throw new ApiError(detail?.code ?? "unexpected", reply.status);
}

/** A weak signal can keep a request waiting for minutes. Nobody should have to. */
const PATIENCE = 15_000;

const kept = new Map<string, Promise<unknown>>();

/**
 * Asks for something a screen shows. Returns a way to stop caring, for the end of an effect:
 * on a slow phone, the answer to an old question can arrive after the answer to a new one.
 */
export function load<T>(
  path: string,
  show: (answer: T) => void,
  fail: (code: string) => void = () => {},
): () => void {
  let wanted = true;
  api<T>(path).then(
    (answer) => wanted && show(answer),
    (e: ApiError) => wanted && fail(e.code),
  );
  return () => {
    wanted = false;
  };
}

/** Like `api`, for things that don't change while the page is open. */
export function apiOnce<T>(path: string): Promise<T> {
  let found = kept.get(path) as Promise<T> | undefined;
  if (!found) {
    found = api<T>(path);
    kept.set(path, found);
    found.catch(() => kept.delete(path));
  }
  return found;
}
