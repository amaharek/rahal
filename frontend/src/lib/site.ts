/** The website's address. Set only when building the phone apps, whose own pages live elsewhere. */
const SITE = process.env.NEXT_PUBLIC_RAHAL_SITE ?? "";

export const IS_APP = Boolean(process.env.NEXT_PUBLIC_RAHAL_SITE);

/** What our own requests start with. The website asks the address it came from. */
export const API = SITE;

/** What links to other people start with. */
export const siteUrl = () => SITE || (typeof window === "undefined" ? "" : window.location.origin);
