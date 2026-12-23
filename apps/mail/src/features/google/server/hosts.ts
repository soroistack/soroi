import { env } from "~/platform/env";

/** The address to call for a Google URL. Development and tests may send it to the local fake. */
export function googleUrl(url: string) {
  if (!env.GOOGLE_FAKE_URL) return url;
  const { pathname, search } = new URL(url);
  return `${env.GOOGLE_FAKE_URL}${pathname}${search}`;
}
