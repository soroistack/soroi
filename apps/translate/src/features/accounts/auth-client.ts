import { createAuthClient } from "better-auth/react";
import { getBaseUrl } from "~/platform/base-url";

export const authClient = createAuthClient({ baseURL: getBaseUrl() });
