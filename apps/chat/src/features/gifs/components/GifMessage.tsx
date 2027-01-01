// The height is fixed, so the list never jumps when the GIF loads.
export function GifMessage({ label, url }: { label: string; url: string }) {
  return (
    <img
      src={url}
      alt={label}
      title={label}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="rounded-control mt-1.5 block h-50 w-fit max-w-full object-contain object-left"
    />
  );
}
