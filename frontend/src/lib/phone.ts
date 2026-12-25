/** The phone's own features. The website never downloads them: there, `phone` is null. */
export const phone = process.env.NEXT_PUBLIC_RAHAL_SITE
  ? {
      /** Runs something on the phone. A feature that fails must never stop the game. */
      async use<T>(work: (native: typeof import("./native")) => Promise<T>): Promise<T | null> {
        try {
          return await work(await import("./native"));
        } catch (e) {
          console.warn("The phone said no:", e);
          return null;
        }
      },
    }
  : null;

let key: Promise<string> | undefined;

/** Names the player to our API, like the website's cookie does. Empty on the website. */
export function playerKey(): Promise<string> {
  key ??= phone ? phone.use((n) => n.loadKey()).then((found) => found ?? "") : Promise.resolve("");
  return key;
}

export async function keepPlayerKey(value: string): Promise<void> {
  key = Promise.resolve(value);
  await phone?.use((n) => n.saveKey(value));
}
