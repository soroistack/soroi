// Suite mode links to Soroi Account, which signs people in and manages workspaces. The shell
// loader sends the origins, because the browser gets no env. Null in the default mode.
export interface SuiteLinks {
  account: string;
  git: string;
  site: string;
}

export const accountHref = (suite: SuiteLinks, path: string) =>
  `${suite.account}${path}`;

export function accountReauthHref(suite: SuiteLinks, href: string) {
  const back = new URL(href, suite.git).toString();
  return accountHref(suite, `/reauth?next=${encodeURIComponent(back)}`);
}

/** The account login, which sends the person back to this Git page afterwards. */
export function accountLoginHref(suite: SuiteLinks, href: string) {
  const back = new URL(href, suite.git).toString();
  return accountHref(suite, `/login?next=${encodeURIComponent(back)}`);
}
