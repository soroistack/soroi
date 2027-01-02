// A stamp with the paper plane of the app, and a postmark over it.
export function Stamp() {
  return (
    <div aria-hidden className="relative w-fit">
      <div className="send-stamp">
        <svg viewBox="0 0 96 116" className="block w-full">
          <rect width="96" height="116" className="fill-accent" />
          <path
            d="M81 28 17 52c-3 1-3 5 0 6l22 8z"
            className="fill-accent-ink"
          />
          <path
            d="M81 28 47 91c-1 3-5 2-6-1l-7-24z"
            className="fill-accent-ink"
            opacity="0.6"
          />
        </svg>
      </div>
      <svg
        viewBox="0 0 200 90"
        fill="none"
        strokeWidth="2.5"
        className="stroke-fg/60 absolute top-10 right-14 w-52"
      >
        <circle cx="150" cy="45" r="40" />
        <circle cx="150" cy="45" r="27" />
        <path d="M4 25c14-8 24 8 38 0s24 8 38 0 14-4 24-2M4 40c14-8 24 8 38 0s24 8 38 0 14-4 24-2M4 55c14-8 24 8 38 0s24 8 38 0 14-4 24-2M4 70c14-8 24 8 38 0s24 8 38 0 14-4 24-2" />
      </svg>
    </div>
  );
}
