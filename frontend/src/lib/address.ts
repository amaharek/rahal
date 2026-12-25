/**
 * Some addresses hold a code, such as /race/K7QM2P. The website's server can answer any of them,
 * but the phone apps hold a fixed set of files. Inside the apps such an address becomes one file
 * with the code in its query: /race/_?code=K7QM2P.
 */
const PARTS: Record<string, string[]> = {
  play: ["map"],
  archive: ["map", "day"],
  c: ["code"],
  race: ["code"],
  r: ["map", "route"],
};
const PAGES = new Set(
  "questions practice archive weekly maps race rankings stats help account settings feedback privacy".split(
    " ",
  ),
);

export function insideApp(address: string): string {
  const [path = "", query = ""] = address.split("?");
  const [page = "", ...values] = path.split("/").filter(Boolean);
  const names = PARTS[page];
  if (!names || values.length !== names.length) return address;
  const parts = new URLSearchParams();
  names.forEach((name, i) => {
    parts.set(name, decodeURIComponent(values[i] as string));
  });
  // On a page that is already open, the real values are in the query.
  for (const [name, value] of new URLSearchParams(query)) parts.set(name, value);
  return `/${page}${"/_".repeat(names.length)}?${parts}`;
}

/** The page a link leads to, for links that open the app from outside. Others lead home. */
export function fromLink(link: string, languages: readonly string[]): string {
  const [, scheme, rest = ""] = link.match(/^([a-z][a-z0-9+.-]*):\/\/(.*)$/i) ?? [];
  // rahal://c/CODE has no host in front of its path.
  const address = scheme?.startsWith("http") ? rest.replace(/^[^/?#]*/, "") : rest;
  const [path = "", query] = (address.split("#")[0] as string).split("?");
  const steps = path.split("/").filter(Boolean);
  if (languages.includes(steps[0] ?? "")) steps.shift();
  const [page = "", ...values] = steps;
  const known = values.length ? PARTS[page]?.length === values.length : PAGES.has(page);
  if (!known) return "/";
  return `/${steps.join("/")}${query ? `?${query}` : ""}`;
}
