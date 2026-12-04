import { execFile } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { addDays, format } from "date-fns";
import { and, eq, inArray, sql } from "drizzle-orm";
import { todayIn } from "~/features/media/dates";
import { ingest } from "~/features/media/server/ingest";
import { removeMediaFiles } from "~/features/media/server/storage";
import { db, pool } from "~/platform/db";
import { album, albumItem, media, privateVault } from "~/platform/schema";

import type { Shot, Trip, When } from "./seed-data";
import { albums, clips, favorites, shots, trips } from "./seed-data";

// Demo photo libraries for Mari, Jaan and Liis in Acme (Europe/Tallinn), with albums.
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
// Pictures download once from Lorem Picsum into .data/seed-cache. A second run replaces the demo data.
const WORKSPACE = "Acme";
const ZONE = "Europe/Tallinn";
const CACHE = resolve(".data/seed-cache");
const run = promisify(execFile);

const [workspace] = (
  await db.execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
).rows;
const people = (
  await db.execute<{ id: string; email: string }>(
    sql`select id, email from auth.users where email in ('mari@soroi.test', 'jaan@soroi.test', 'liis@soroi.test')`,
  )
).rows;
const userId = (name: string) =>
  people.find((row) => row.email === `${name}@soroi.test`)?.id;
const owners = {
  mari: userId("mari"),
  jaan: userId("jaan"),
  liis: userId("liis"),
};
if (!workspace || !owners.mari || !owners.jaan || !owners.liis) {
  throw new Error(
    "No Acme workspace or demo people. Run `pnpm seed` in apps/account first.",
  );
}

const today = todayIn(ZONE);
const todayDate = new Date(`${today}T12:00:00Z`);

function dayOf(when: When) {
  if ("day" in when) return when.day;
  if ("daysAgo" in when)
    return format(addDays(todayDate, -when.daysAgo), "yyyy-MM-dd");
  const year = Number(today.slice(0, 4)) - when.yearsAgo;
  return format(
    addDays(new Date(`${year}${today.slice(4)}T12:00:00Z`), when.plusDays ?? 0),
    "yyyy-MM-dd",
  );
}

// A stable small offset per picture, so photos of one trip spread around the place on the map.
function jitter(seed: number) {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return (value - Math.floor(value) - 0.5) * 0.06;
}

const SIZES = {
  wide: [2400, 1200],
  tall: [1600, 2400],
  square: [2000, 2000],
  normal: [2400, 1600],
} as const;

async function download(id: number, shape: keyof typeof SIZES) {
  const [width, height] = SIZES[shape];
  const path = join(CACHE, `${id}-${width}x${height}.jpg`);
  if (existsSync(path)) return path;
  const response = await fetch(
    `https://picsum.photos/id/${id}/${width}/${height}`,
  );
  if (!response.ok) throw new Error(`Picsum ${id}: ${response.status}`);
  await writeFile(path, Buffer.from(await response.arrayBuffer()));
  return path;
}

async function makeClip(id: number, seconds: number) {
  const source = await download(id, "normal");
  const path = join(CACHE, `${id}-clip-${seconds}s.mp4`);
  if (existsSync(path)) return path;
  const frames = seconds * 30;
  await run("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-loop",
    "1",
    "-i",
    source,
    "-vf",
    `scale=2400:1600,zoompan=z='min(zoom+0.0009,1.25)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=30`,
    "-t",
    String(seconds),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    path,
  ]);
  return path;
}

const mediaId = (n: number) =>
  `5eed0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const tripOf = (key: string) => trips.find((trip) => trip.key === key)!;

await mkdir(CACHE, { recursive: true });

// Out with the old demo data: every photo, album and Private password of the three people in Acme.
const ownerIds = Object.values(owners) as string[];
const old = await db
  .select({ id: media.id })
  .from(media)
  .where(
    and(eq(media.workspaceId, workspace.id), inArray(media.ownerId, ownerIds)),
  );
await db
  .delete(album)
  .where(
    and(eq(album.workspaceId, workspace.id), inArray(album.ownerId, ownerIds)),
  );
await db
  .delete(media)
  .where(inArray(media.id, old.map((row) => row.id).concat(mediaId(0))));
await Promise.all(old.map((row) => removeMediaFiles(row.id)));
// Private starts without a password, so the demo shows its setup.
await db
  .delete(privateVault)
  .where(
    and(
      eq(privateVault.workspaceId, workspace.id),
      inArray(privateVault.ownerId, ownerIds),
    ),
  );

const idsByPicsum = new Map<string, string>();
let count = 0;

async function add(
  n: number,
  trip: Trip,
  shot: {
    picsum: number;
    labels: string[];
    description: string;
    path: string;
    fileName: string;
    type: string;
  },
  index: number,
) {
  const day = dayOf(trip.when[index % trip.when.length]!);
  const minutes = 9 * 60 + ((shot.picsum * 37 + index * 53) % (10 * 60));
  const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:${String(shot.picsum % 60).padStart(2, "0")}`;
  const result = await ingest(db, {
    id: mediaId(n),
    body: createReadStream(shot.path),
    fileName: shot.fileName,
    declaredType: shot.type,
    lastModified: null,
    timeZone: ZONE,
    workspaceId: workspace!.id,
    ownerId: owners[trip.owner]!,
    overrides: {
      takenAt: `${day} ${time}`,
      latitude: trip.at[0] + jitter(shot.picsum),
      longitude: trip.at[1] + jitter(shot.picsum + 1000),
      place: trip.place,
      camera: trip.camera,
      settings: trip.camera.startsWith("FUJIFILM")
        ? {
            lens: "23mm F2",
            aperture: [2, 2.8, 4, 5.6, 8][shot.picsum % 5],
            exposure: `1/${[125, 250, 500, 1000][shot.picsum % 4]} s`,
            focalLength: 23,
            iso: [160, 200, 400, 800][shot.picsum % 4],
          }
        : {
            aperture: 1.8,
            exposure: `1/${[60, 120, 240, 500][shot.picsum % 4]} s`,
            focalLength: 6.9,
            iso: [50, 64, 100, 400][shot.picsum % 4],
          },
      labels: shot.labels,
      description: shot.description,
      favorite:
        favorites.includes(shot.picsum) && shot.type.startsWith("image/"),
    },
  });
  if (result.status === "added" || result.status === "duplicate") {
    idsByPicsum.set(
      `${trip.owner}:${shot.picsum}${shot.type.startsWith("video/") ? ":clip" : ""}`,
      result.id,
    );
    count += 1;
  }
}

const perTrip = new Map<string, number>();
for (const [
  n,
  [picsum, key, labels, description, shape],
] of shots.entries() as IterableIterator<[number, Shot]>) {
  const trip = tripOf(key);
  const index = perTrip.get(key) ?? 0;
  perTrip.set(key, index + 1);
  const path = await download(picsum, shape ?? "normal");
  const fileName = trip.camera.startsWith("FUJIFILM")
    ? `DSCF${4000 + picsum}.JPG`
    : `IMG_${2000 + picsum * 7}.JPG`;
  await add(
    n + 1,
    trip,
    { picsum, labels, description, path, fileName, type: "image/jpeg" },
    index,
  );
  process.stdout.write(".");
}
for (const [n, clip] of clips.entries()) {
  const trip = tripOf(clip.trip);
  const path = await makeClip(clip.from, clip.seconds);
  await add(
    900 + n,
    trip,
    {
      picsum: clip.from,
      labels: clip.labels,
      description: clip.description,
      path,
      fileName: `VID_${3000 + clip.from}.MP4`,
      type: "video/mp4",
    },
    n,
  );
  process.stdout.write("v");
}

for (const spec of albums) {
  const ownerId = owners[spec.owner]!;
  const items = shots
    .filter(([, key]) => spec.trips.includes(key))
    .map(([picsum]) => idsByPicsum.get(`${spec.owner}:${picsum}`))
    .concat(
      clips
        .filter((clip) => spec.trips.includes(clip.trip))
        .map((clip) => idsByPicsum.get(`${spec.owner}:${clip.from}:clip`)),
    )
    .filter((id): id is string => Boolean(id));
  const [row] = await db
    .insert(album)
    .values({
      workspaceId: workspace.id,
      ownerId,
      title: spec.title,
      coverId: idsByPicsum.get(`${spec.owner}:${spec.cover}`) ?? null,
      workspaceAccess: spec.workspaceAccess,
      shareToken: spec.shareToken ?? null,
    })
    .returning({ id: album.id });
  const extra = (spec.extra?.picsum ?? [])
    .map((picsum) => idsByPicsum.get(`${spec.extra!.owner}:${picsum}`))
    .filter((id): id is string => Boolean(id));
  await db.insert(albumItem).values([
    ...items.map((mediaIdValue) => ({
      albumId: row!.id,
      mediaId: mediaIdValue,
      addedBy: ownerId,
    })),
    ...extra.map((mediaIdValue) => ({
      albumId: row!.id,
      mediaId: mediaIdValue,
      addedBy: owners[spec.extra!.owner]!,
    })),
  ]);
}

await pool.end();
console.info(
  `\nSeeded ${count} photos and videos and ${albums.length} albums in ${WORKSPACE}.`,
);
