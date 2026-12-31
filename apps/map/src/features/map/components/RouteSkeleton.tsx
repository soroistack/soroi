export function RouteSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">Finding routes</span>
      {["w-40", "w-28"].map((width) => (
        <div
          key={width}
          className="bg-raised/50 flex animate-pulse items-start justify-between rounded-xl px-3 py-3"
        >
          <span className="flex flex-col gap-2">
            <span className={`bg-line-strong h-3.5 rounded ${width}`} />
            <span className="bg-line h-3 w-20 rounded" />
          </span>
          <span className="bg-line-strong h-3.5 w-12 rounded" />
        </div>
      ))}
    </div>
  );
}
