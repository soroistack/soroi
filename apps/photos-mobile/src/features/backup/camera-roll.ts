import type { PermissionResponse } from "expo-media-library/legacy";
import type {
  Access,
  RollItem,
  RollPart,
} from "~/features/backup/camera-roll.shared";
import { File, Paths, UploadType } from "expo-file-system";
import { Asset, AssetUriVersion } from "expo-media-library";
import {
  addListener,
  deleteAssetsAsync,
  getAssetsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
} from "expo-media-library/legacy";
import { Platform } from "react-native";
import { editedName, liveVideoName, mimeOf } from "~/features/backup/plan";

export type {
  Access,
  RollItem,
  RollPart,
} from "~/features/backup/camera-roll.shared";

// The phone's photo library. camera-roll.web.ts stands in for it in the browser test build.

const PAGE = 500;

// expo-media-library does not show every file of an iPhone item: the RAW of a RAW+JPEG pair and the
// other pictures of a burst stay hidden, so they are not backed up, but a delete takes them too.
// Android asks the person before an app deletes photos only since Android 11.
export const canFreeUp =
  Platform.OS === "android" && Number(Platform.Version) >= 30;

function accessOf(permission: PermissionResponse): Access {
  if (!permission.granted) return "none";
  return permission.accessPrivileges === "limited" ? "limited" : "all";
}

export async function rollAccess() {
  return accessOf(await getPermissionsAsync(false, ["photo", "video"]));
}

export async function askRollAccess() {
  return accessOf(await requestPermissionsAsync(false, ["photo", "video"]));
}

/** Every photo and video on the phone, newest first. */
export async function listRoll() {
  const items: RollItem[] = [];
  const seen = new Set<string>();
  let after: string | undefined;
  for (;;) {
    const page = await getAssetsAsync({
      first: PAGE,
      after,
      mediaType: ["photo", "video"],
      sortBy: [["creationTime", false]],
    });
    for (const asset of page.assets) {
      if (seen.has(asset.id)) continue;
      seen.add(asset.id);
      items.push({
        id: asset.id,
        name: asset.filename,
        kind: asset.mediaType === "video" ? "video" : "photo",
        created: asset.creationTime || asset.modificationTime,
        modified: asset.modificationTime,
        thumb: asset.uri,
      });
    }
    if (!page.hasNextPage) return items;
    after = page.endCursor;
  }
}

function partAt(
  item: RollItem,
  uri: string,
  name: string,
  kind: RollItem["kind"],
  copy: { temporary?: boolean; exported?: boolean } = {},
): RollPart {
  const file = new File(uri);
  if (!file.exists) throw new Error(`${item.name} could not be read.`);
  return {
    uri,
    name,
    mime: mimeOf(name, kind),
    size: file.size,
    temporary: copy.temporary ?? false,
    exported: copy.exported ?? false,
  };
}

// iOS keeps the original of an edited item. Both versions go to the backup, and the video of a
// Live Photo. iCloud originals download first.
async function iosParts(item: RollItem) {
  const asset = new Asset(`ph://${item.id}`);
  const subtypes = await asset.getMediaSubtypes();
  const original = await asset.getUri({ version: AssetUriVersion.ORIGINAL });
  const parts = [partAt(item, original, item.name, item.kind)];
  const current = await asset.getUri();
  if (current !== original) {
    const exported = current.includes("MediaLibraryUriExtractorDirectory");
    parts.push(
      partAt(item, current, editedName(item.name, current), item.kind, {
        temporary: exported,
        exported,
      }),
    );
  }
  if (subtypes.some((subtype) => subtype === "livePhoto")) {
    const video = await asset.getLivePhotoVideoUri();
    if (!video) throw new Error(`The video of ${item.name} could not be read.`);
    parts.push(
      partAt(item, video, liveVideoName(item.name, video), "video", {
        temporary: true,
      }),
    );
  }
  return parts;
}

/** The files of one item. Throws when one of them cannot be read, so nothing is left out quietly. */
export async function partsOf(item: RollItem) {
  if (Platform.OS === "ios") return iosParts(item);
  return [partAt(item, item.thumb, item.name, item.kind)];
}

export function releaseParts(parts: RollPart[]) {
  for (const part of parts) {
    const file = new File(part.uri);
    if (part.temporary && file.exists) file.delete();
  }
}

export async function hashOf(part: RollPart) {
  return (await new File(part.uri).digest("SHA-256")).toLowerCase();
}

// iOS sends background uploads from a system process that cannot read the photo library's own
// folders. A copy in the app's cache can, so iOS uploads that copy when there is room for it.
function uploadCopy(part: RollPart) {
  if (Platform.OS !== "ios") return null;
  if (Paths.availableDiskSpace < part.size + 500 * 1024 ** 2) return null;
  const copy = new File(Paths.cache, "photos-upload");
  if (copy.exists) copy.delete();
  new File(part.uri).copySync(copy);
  return copy;
}

/** Sends one file as the raw body. Throws when the connection breaks. */
export async function sendPart(
  part: RollPart,
  url: string,
  headers: Record<string, string>,
  onProgress: (sent: number) => void,
  signal: AbortSignal,
) {
  const copy = uploadCopy(part);
  try {
    const { status, body } = await (copy ?? new File(part.uri)).upload(url, {
      httpMethod: "POST",
      uploadType: UploadType.BINARY_CONTENT,
      mimeType: part.mime,
      headers,
      sessionType: Platform.OS === "ios" && !copy ? "foreground" : "background",
      onProgress: ({ bytesSent }) => onProgress(bytesSent),
      signal,
    });
    return { status, body };
  } finally {
    if (copy?.exists) copy.delete();
  }
}

/** The phone shows its own question. Throws when the person says no. */
export async function deleteFromPhone(ids: string[]) {
  await deleteAssetsAsync(ids);
}

/** Calls back when photos come or go. Returns the stop. */
export function onRollChange(listener: () => void) {
  const subscription = addListener(listener);
  return () => subscription.remove();
}
