import { useEffect, useState } from "react";

/** The time, renewed every 20 seconds. Starts from `first`, so the server and the browser draw the same page. */
export function useNow(first: number) {
  const [now, setNow] = useState(first);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 20_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
