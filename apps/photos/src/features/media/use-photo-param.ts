import { useNavigate, useSearch } from "@tanstack/react-router";

type WithPhoto = { photo?: string };

// The open photo lives in the URL (?photo=<id>), so a link opens it and Back closes it.
export function usePhotoParam() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as WithPhoto;
  const go = (photo: string | undefined, replace: boolean) =>
    void navigate({
      to: ".",
      search: ((prev: WithPhoto) => ({ ...prev, photo })) as never,
      replace,
      resetScroll: false,
    });
  return {
    photoId: search.photo,
    open: (id: string) => go(id, false),
    move: (id: string) => go(id, true),
    close: () => go(undefined, false),
  };
}
