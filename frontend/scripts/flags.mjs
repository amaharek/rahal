// Copies the flag images we serve ourselves. Runs before every build and dev start.
import { cp } from "node:fs/promises";

const from = new URL("../node_modules/flag-icons/", import.meta.url);
const to = new URL("../public/flags/", import.meta.url);
await cp(new URL("flags/4x3/", from), to, { recursive: true });
await cp(new URL("LICENSE", from), new URL("LICENSE", to));
