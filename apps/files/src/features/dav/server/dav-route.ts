import { defineHandler } from "nitro/h3";
import { handleDav } from "~/features/dav/server/dav";

// A plain Nitro route: TanStack routes do not take WebDAV methods like PROPFIND and MKCOL.
export default defineHandler((event) => handleDav(event.req));
