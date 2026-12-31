export function GameFilm({ id, className }: { id: string; className: string }) {
  return (
    <video
      className={`object-cover ${className}`}
      src={`/films/${id}.mp4`}
      poster={`/films/${id}.jpg`}
      autoPlay
      muted
      loop
      playsInline
      aria-hidden
    />
  );
}
