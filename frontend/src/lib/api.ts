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
  let reply: Response;
  try {
    reply = await fetch(`/api${path}`, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("offline", 0);
  }
  if (reply.ok) return (reply.status === 204 ? undefined : await reply.json()) as T;
  const detail = await reply.json().then(
    (j) => j.detail,
    () => null,
  );
  throw new ApiError(detail?.code ?? "unexpected", reply.status);
}

const kept = new Map<string, Promise<unknown>>();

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
