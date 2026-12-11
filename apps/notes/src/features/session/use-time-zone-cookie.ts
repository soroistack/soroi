import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { sessionQuery } from "~/features/session/functions";
import { TIME_ZONE_COOKIE } from "~/features/session/time-zone";

// The server picks "today" for due dates in the zone from the cookie. When the browser's zone
// differs, this stores it and loads the page data again. That happens on the first visit and after travel.
export function useTimeZoneCookie(serverZone: string) {
  const router = useRouter();
  const queryClient = useQueryClient();
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone || zone === serverZone) return;
    document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax`;
    queryClient.removeQueries({ queryKey: sessionQuery.queryKey });
    void router.invalidate();
  }, [router, queryClient, serverZone]);
}
