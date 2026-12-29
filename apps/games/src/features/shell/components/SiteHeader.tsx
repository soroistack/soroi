import {
  Link,
  getRouteApi,
  useLocation,
  useRouter,
} from "@tanstack/react-router";
import { signOut } from "~/features/session/functions";
import { accountLoginUrl } from "~/platform/account-links";

const root = getRouteApi("__root__");

const LINK =
  "text-fg-muted hover:text-fg -mr-3 rounded-md px-3 py-2 text-sm transition-colors duration-150";

export function SiteHeader() {
  const session = root.useLoaderData();
  const { href } = useLocation();
  const router = useRouter();

  async function leave() {
    await signOut();
    await router.invalidate();
  }

  return (
    <header className="from-canvas/80 absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-linear-to-b to-transparent px-4 pt-4 pb-12 sm:px-10 sm:pt-6">
      <Link to="/" className="text-lg font-semibold tracking-tight">
        Soroi Games
      </Link>
      {session ? (
        <div className="flex items-center">
          <span className="text-sm">
            {session.playerName ?? session.name ?? session.email}
          </span>
          <button type="button" onClick={leave} className={LINK}>
            Sign out
          </button>
        </div>
      ) : (
        <a href={accountLoginUrl(href)} className={LINK}>
          Sign in with Soroi
        </a>
      )}
    </header>
  );
}
