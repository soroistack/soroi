import { useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { FileImage, ImageUp } from "lucide-react";
import { PhotoPrint } from "~/features/landing/components/PhotoPrint";
import {
  dayKeyOf,
  dayLabel,
  todayIn,
  wallClockIn,
  wallClockOf,
} from "~/features/media/dates";

// The day the app would put the file on: from its EXIF data, else its modified time.
async function dayOf(file: File) {
  const { default: exifr } = await import("exifr");
  const tags = (await exifr
    .parse(file, { reviveValues: false })
    .catch(() => null)) as Record<string, unknown> | null;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const takenAt =
    wallClockOf(tags?.DateTimeOriginal) ??
    wallClockOf(tags?.CreateDate) ??
    wallClockIn(new Date(file.lastModified), zone);
  return dayLabel(dayKeyOf(takenAt), todayIn(zone));
}

// An empty print. A visitor puts a photo in it and sees its day. Nothing is uploaded.
export function FirstPhoto({ signInHref }: { signInHref: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{
    url: string;
    name: string;
    day: string;
    broken: boolean;
  } | null>(null);
  const [over, setOver] = useState(false);

  async function show(file: File | undefined) {
    if (!file) return;
    const day = await dayOf(file);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto({
      url: URL.createObjectURL(file),
      name: file.name,
      day,
      broken: false,
    });
  }

  return (
    <PhotoPrint className="flex flex-col gap-8 px-4 pt-4 pb-8 sm:gap-10 sm:px-8 sm:pt-8 sm:pb-12">
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          void show(event.dataTransfer.files[0]);
        }}
        className={cn(
          "photos-frame text-fg-muted hover:text-fg relative grid w-full cursor-pointer place-items-center overflow-hidden transition-colors duration-150",
          over ? "bg-accent/20" : "bg-raised hover:bg-accent/10",
        )}
      >
        {photo && !photo.broken ? (
          <img
            key={photo.url}
            src={photo.url}
            alt={photo.name}
            onError={() => setPhoto({ ...photo, broken: true })}
            className="photos-develop absolute inset-0 size-full object-cover"
          />
        ) : (
          <span className="flex flex-col items-center gap-3 px-6 text-center">
            {photo ? (
              <FileImage className="size-8" />
            ) : (
              <ImageUp className="text-accent size-8" />
            )}
            <span className="text-lg font-medium">
              {photo ? photo.name : "Try it with one of yours"}
            </span>
            <span className="text-sm">
              {photo
                ? "This browser cannot show the file here."
                : "Drop a photo here or pick one. It stays on your device."}
            </span>
          </span>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*,.heic,.heif"
        aria-label="Pick a photo"
        className="hidden"
        onChange={(event) => {
          void show(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div aria-live="polite" className="flex flex-col gap-3">
          <h2 className="trail-heading font-display font-medium">
            {photo ? photo.day : "Your first photo"}
          </h2>
          <p className="text-fg-muted text-lg leading-8">
            {photo
              ? "That is its day. Sign in to put it there."
              : "It has a day too."}
          </p>
        </div>
        <a
          href={signInHref}
          className="rounded-control bg-accent text-accent-ink inline-flex h-14 shrink-0 items-center self-start px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85 sm:self-auto"
        >
          Sign in
        </a>
      </div>
    </PhotoPrint>
  );
}
