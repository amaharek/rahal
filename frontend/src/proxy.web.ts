import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  matcher: ["/((?!api|auth/v1|_next|icon|apple-icon|.*\\..*).*)"],
};
