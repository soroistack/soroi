export function ItemPicture({ pictureId }: { pictureId: string | null }) {
  if (!pictureId) return null;
  return (
    <img
      src={`/api/social/picture/${pictureId}`}
      alt=""
      loading="lazy"
      className="rounded-control size-16 shrink-0 object-cover"
    />
  );
}
