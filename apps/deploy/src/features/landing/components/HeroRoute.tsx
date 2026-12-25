// The way from the domain to the version that serves it. Wide screens have the versions beside
// the shop, phones have them above it.
const WIDE = {
  next: "M0 44H96",
  now: "M0 236C52 236 44 44 96 44",
};

export function HeroRoute({
  switched,
  busy,
}: {
  switched: boolean;
  // Requests run along the route while the film plays.
  busy: boolean;
}) {
  const routes = [
    { key: "now", drawn: !switched, wide: WIDE.now, x: "25%" },
    { key: "next", drawn: switched, wide: WIDE.next, x: "75%" },
  ];
  return (
    <div aria-hidden className="deploy-route" data-busy={busy || undefined}>
      <svg viewBox="0 0 96 352" className="max-xl:hidden">
        {routes.map(({ key, drawn, wide }) => (
          <g key={key} data-drawn={drawn || undefined}>
            <path d={wide} pathLength={1} />
            <path d={wide} pathLength={1} className="deploy-request" />
          </g>
        ))}
        <circle cx="96" cy="44" r="5" />
      </svg>
      <svg className="xl:hidden">
        {routes.map(({ key, drawn, x }) => (
          <g key={key} data-drawn={drawn || undefined}>
            <line x1={x} x2={x} y1="0" y2="100%" pathLength={1} />
            <circle cx={x} cy="100%" r="5" />
          </g>
        ))}
      </svg>
    </div>
  );
}
