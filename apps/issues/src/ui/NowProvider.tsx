import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { NowContext } from "~/ui/now-context";

export function NowProvider({
  renderedAt,
  children,
}: {
  renderedAt: number;
  children: ReactNode;
}) {
  const [now, setNow] = useState(renderedAt);
  // effect: hydration renders with the server time. Then relative times follow the browser
  // clock, so an issue made after the page loaded does not read "in 1 minute".
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, []);
  return <NowContext value={now}>{children}</NowContext>;
}
