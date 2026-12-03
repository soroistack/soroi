import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { CameraSettings } from "~/features/media/server/schema";
import exifr from "exifr";
import { wallClockIn } from "~/features/media/dates";
import { env } from "~/platform/env";

const run = promisify(execFile);

export type FileMeta = {
  takenAt: string | null;
  latitude: number | null;
  longitude: number | null;
  camera: string | null;
  settings: CameraSettings;
  width?: number;
  height?: number;
  durationMs?: number;
};

const EMPTY: FileMeta = {
  takenAt: null,
  latitude: null,
  longitude: null,
  camera: null,
  settings: {},
};

// "2024:07:15 14:03:22" from EXIF, "2024-07-15T14:03:22+0300" from QuickTime: both give the wall clock.
export function wallClockOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match =
    /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(
      value.trim(),
    );
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match;
  if (y === "0000" || Number(mo) < 1 || Number(mo) > 12) return null;
  return `${y}-${mo}-${d} ${h}:${mi}:${s}`;
}

function validCoordinates(latitude: unknown, longitude: unknown) {
  if (typeof latitude !== "number" || typeof longitude !== "number")
    return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  // Phones write 0,0 when they had no fix.
  if (latitude === 0 && longitude === 0) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

function cameraName(make: unknown, model: unknown) {
  const makeText = typeof make === "string" ? make.trim() : "";
  const modelText = typeof model === "string" ? model.trim() : "";
  if (!modelText) return makeText || null;
  // Many models already start with the make: "Canon EOS R6", "NIKON Z 6".
  if (
    modelText
      .toLowerCase()
      .startsWith(makeText.toLowerCase().split(" ")[0] ?? "")
  )
    return modelText;
  return `${makeText} ${modelText}`.trim();
}

function exposureLabel(value: unknown) {
  if (typeof value !== "number" || value <= 0) return undefined;
  return value >= 1 ? `${value} s` : `1/${Math.round(1 / value)} s`;
}

function numberOrUndefined(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export async function readPhotoMeta(path: string): Promise<FileMeta> {
  const tags = (await exifr
    .parse(path, { tiff: true, exif: true, gps: true, reviveValues: false })
    .catch(() => null)) as Record<string, unknown> | null;
  if (!tags) return EMPTY;
  const where = validCoordinates(tags.latitude, tags.longitude);
  return {
    takenAt:
      wallClockOf(tags.DateTimeOriginal) ??
      wallClockOf(tags.CreateDate) ??
      wallClockOf(tags.ModifyDate),
    latitude: where?.latitude ?? null,
    longitude: where?.longitude ?? null,
    camera: cameraName(tags.Make, tags.Model),
    settings: {
      lens: typeof tags.LensModel === "string" ? tags.LensModel : undefined,
      iso: numberOrUndefined(tags.ISO),
      aperture: numberOrUndefined(tags.FNumber),
      exposure: exposureLabel(tags.ExposureTime),
      focalLength: numberOrUndefined(tags.FocalLength),
    },
  };
}

// "+59.4370+024.7536+030.000/" from iPhone and Android videos.
export function parseIso6709(value: unknown) {
  if (typeof value !== "string") return null;
  const match = /^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/.exec(value);
  return match ? validCoordinates(Number(match[1]), Number(match[2])) : null;
}

type Probe = {
  streams?: {
    codec_type?: string;
    width?: number;
    height?: number;
    tags?: Record<string, string>;
    side_data_list?: { rotation?: number }[];
  }[];
  format?: { duration?: string; tags?: Record<string, string> };
};

// Videos store the time in UTC, except Apple's own tag, which keeps the local time with its offset.
export async function readVideoMeta(
  path: string,
  timeZone: string,
): Promise<FileMeta> {
  const probe = await run(env.FFPROBE_PATH, [
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_streams",
    "-show_format",
    path,
  ])
    .then(({ stdout }) => JSON.parse(stdout) as Probe)
    .catch(() => null);
  if (!probe) return EMPTY;
  const video = probe.streams?.find((stream) => stream.codec_type === "video");
  const tags = { ...video?.tags, ...probe.format?.tags };
  const rotation = Math.abs(
    video?.side_data_list?.find((item) => item.rotation !== undefined)
      ?.rotation ?? Number(tags.rotate ?? 0),
  );
  const turned = rotation === 90 || rotation === 270;
  const created = tags.creation_time ? new Date(tags.creation_time) : null;
  const where = parseIso6709(
    tags["com.apple.quicktime.location.ISO6709"] ?? tags.location,
  );
  return {
    takenAt:
      wallClockOf(tags["com.apple.quicktime.creationdate"]) ??
      (created &&
      !Number.isNaN(created.getTime()) &&
      created.getUTCFullYear() > 1970
        ? wallClockIn(created, timeZone)
        : null),
    latitude: where?.latitude ?? null,
    longitude: where?.longitude ?? null,
    camera: cameraName(
      tags["com.apple.quicktime.make"],
      tags["com.apple.quicktime.model"],
    ),
    settings: {},
    width: (turned ? video?.height : video?.width) ?? 0,
    height: (turned ? video?.width : video?.height) ?? 0,
    durationMs: probe.format?.duration
      ? Math.round(Number(probe.format.duration) * 1000)
      : undefined,
  };
}
