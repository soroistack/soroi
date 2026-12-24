const line = "bg-fg/10 block h-1 rounded-full";
const small = "text-fg-muted truncate text-xs leading-4";
const mono = "truncate font-mono text-xs leading-4";

export type FlowTimer = { minutes: number; running: boolean };

export function TileResult({
  id,
  shown,
  timer,
}: {
  id: string;
  shown: boolean;
  timer: FlowTimer;
}) {
  switch (id) {
    case "notes":
      return (
        <div className="flex flex-col gap-1.5">
          <span className="truncate text-xs leading-4 font-medium">
            Plan: Ratas booking
          </span>
          <span className={`${line} w-11/12`} />
          <span className={`${line} w-3/4`} />
          <span className={`${line} w-1/2`} />
        </div>
      );
    case "design":
      return (
        <div className="flex items-end gap-2">
          <span className="border-line-strong bg-surface flex h-11 w-16 flex-col gap-1 rounded-md border p-1">
            <span className="bg-fg/15 h-1 w-1/2 rounded-full" />
            <span className="bg-app/25 flex-1 rounded-sm" />
            <span className="bg-app h-1.5 w-1/2 rounded-full" />
          </span>
          <span className="border-line-strong bg-surface flex h-11 w-6 flex-col gap-1 rounded-md border p-0.5">
            <span className="bg-app/25 flex-1 rounded-sm" />
            <span className="bg-app h-1 rounded-full" />
          </span>
          <span className={`${small} max-sm:hidden`}>2 frames</span>
        </div>
      );
    case "issues":
      return (
        <div className="grid grid-cols-3 gap-0.5">
          {[["RAT-3", "RAT-4"], ["RAT-2"], ["RAT-1"]].map((column, index) => (
            <div key={index} className="flex flex-col gap-0.5">
              {column.map((key) => (
                <span
                  key={key}
                  className="border-app bg-raised truncate rounded-sm border-l-2 px-0.5 font-mono text-xs leading-4"
                >
                  {key}
                </span>
              ))}
            </div>
          ))}
        </div>
      );
    case "git":
      return (
        <div className="flex flex-col gap-1">
          <span className={mono}>!1 Booking page</span>
          <span className="flex gap-2 font-mono text-xs leading-4">
            <span className="text-emerald-600 dark:text-emerald-400">+412</span>
            <span className="text-danger">-8</span>
            <span className="text-fg-subtle truncate">CI passed</span>
          </span>
        </div>
      );
    case "secrets":
      return (
        <div className="flex flex-col gap-1">
          {["STRIPE_KEY", "DATABASE_URL"].map((key) => (
            <span key={key} className="flex min-w-0 gap-2">
              <span className={mono}>{key}</span>
              <span className="text-fg-subtle font-mono text-xs leading-4">
                ••••
              </span>
            </span>
          ))}
        </div>
      );
    case "translate":
      return (
        <div className="flex flex-col">
          {[
            ["EN", "Book a repair"],
            ["ET", "Broneeri remont"],
            ["FI", "Varaa huolto"],
          ].map(([lang, text]) => (
            <span key={lang} className="flex min-w-0 gap-2 text-xs leading-4">
              <span className="text-app font-mono">{lang}</span>
              <span className="truncate">{text}</span>
            </span>
          ))}
        </div>
      );
    case "deploy":
      return (
        <div className="flex flex-col gap-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="relative flex size-2 shrink-0">
              <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/60" />
              <span className="relative size-2 rounded-full bg-emerald-500" />
            </span>
            <span className={mono}>book.ratas.bike</span>
          </span>
          <span className={small}>HTTPS, backups on</span>
        </div>
      );
    case "monitor":
      return (
        <div className="flex flex-col">
          <span className={mono}>TypeError: slot is null</span>
          <span className={small}>BookingForm.tsx, 4 events</span>
          <span className="text-app truncate text-xs leading-4">
            Resolved in !2
          </span>
        </div>
      );
    case "analytics":
      return (
        <div className="flex flex-col gap-1">
          <span className="flex items-end gap-2">
            <span className="font-display text-xl leading-none font-medium">
              1,284
            </span>
            <span className={small}>visits, 7 days</span>
          </span>
          <svg viewBox="0 0 100 24" className="h-5 w-full" aria-hidden>
            <path
              d="M0 20 L12 18 L24 19 L36 14 L48 15 L60 9 L72 11 L84 5 L100 3"
              fill="none"
              pathLength={100}
              strokeDasharray="100"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className={shown ? "stroke-app animate-flow-draw" : "stroke-app"}
            />
          </svg>
        </div>
      );
    case "posts":
      return (
        <div className="flex items-end gap-1.5">
          {["h-10 w-10", "h-10 w-8", "h-10 w-5.5"].map((size, index) => (
            <span
              key={size}
              className={`from-app to-app/40 grid place-items-center rounded-sm bg-linear-to-br ${size}`}
            >
              {index < 2 && (
                <span className="text-xs font-bold text-white">-20%</span>
              )}
            </span>
          ))}
          <span className={`${small} max-sm:hidden`}>3 sizes</span>
        </div>
      );
    case "mail":
      return (
        <div className="flex flex-col gap-1">
          <span className="truncate text-xs leading-4 font-medium">
            Your repair is booked
          </span>
          <span className={small}>E-mail and SMS</span>
        </div>
      );
    case "time":
      return (
        <div className="flex flex-col gap-1.5">
          <span className="font-display text-2xl leading-none font-medium tabular-nums">
            {Math.floor(timer.minutes / 60)}:
            {String(timer.minutes % 60).padStart(2, "0")}
          </span>
          <span className="flex min-w-0 items-center gap-1.5">
            {timer.running && (
              <span className="bg-app size-1.5 shrink-0 animate-pulse rounded-full" />
            )}
            <span className={small}>Ratas booking</span>
          </span>
        </div>
      );
    default:
      return null;
  }
}
