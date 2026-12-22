import type { Account } from "~/features/account/account";
import type { Phase } from "~/features/backup/plan";
import type { Asset } from "expo-media-library/legacy";
import { useSyncExternalStore } from "react";
import { File, Paths } from "expo-file-system";
import {
  getAssetInfoAsync,
  getAssetsAsync,
  getPermissionsAsync,
} from "expo-media-library/legacy";
import { getNetworkStateAsync } from "expo-network";
import { Platform } from "react-native";
import { readAccount, signOut } from "~/features/account/session";
import { knownHashes, TokenRefused, uploadFile } from "~/features/backup/api";
import {
  hashesOf,
  isHandled,
  markComplete,
  markDone,
  markRefused,
  saveLedger,
} from "~/features/backup/ledger";
import {
  chunks,
  liveVideoName,
  MAX_BYTES,
  mimeOf,
  networkAllows,
} from "~/features/backup/plan";
import { loadSettings } from "~/features/backup/settings";

// One backup pass: list the phone's photos and videos, newest first, skip what the ledger has,
// hash the rest, ask the server which hashes it has, and upload the others one by one.
// It never changes or deletes anything on the phone or in the library.

export type BackupStatus = {
  phase: Phase;
  /** Photos and videos on the phone. */
  total: number;
  /** Of those, not backed up yet. */
  waiting: number;
  /** Uploaded in this pass. */
  sent: number;
  current: { name: string; sent: number; size: number } | null;
  message: string | null;
  /** True when the person gave access to some photos only. */
  limited: boolean;
};

let status: BackupStatus = {
  phase: "idle",
  total: 0,
  waiting: 0,
  sent: 0,
  current: null,
  message: null,
  limited: false,
};
const listeners = new Set<() => void>();

function publish(patch: Partial<BackupStatus>) {
  status = { ...status, ...patch };
  for (const listener of listeners) listener();
}

export function useBackupStatus() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => status,
  );
}

const PAGE = 500;
const BATCH = 20;

type Pass = {
  /** The pass stops starting new uploads after this time. */
  until: number;
  /** Aborts the upload on the way: the app quits or iOS ends the background time. */
  signal: AbortSignal;
  /** "Back up now" runs even when automatic backup is off. */
  manual: boolean;
};

class Stop extends Error {}

/** Every photo and video of the phone, newest first. */
export async function allAssets() {
  const assets: Asset[] = [];
  let after: string | undefined;
  for (;;) {
    const page = await getAssetsAsync({
      first: PAGE,
      after,
      mediaType: ["photo", "video"],
      sortBy: [["creationTime", false]],
    });
    assets.push(...page.assets);
    if (!page.hasNextPage) return assets;
    after = page.endCursor;
  }
}

type Part = { file: File; name: string; mime: string; hash: string };

// The files of one asset: the photo or video, and the video of a Live Photo. iCloud originals
// download first. A string says why the server will never take it.
async function partsOf(asset: Asset): Promise<Part[] | string> {
  const info = await getAssetInfoAsync(asset);
  const uri = info.localUri ?? asset.uri;
  const mime = mimeOf(asset.filename);
  if (!mime) return `${asset.filename} is not a type Soroi Photos takes.`;
  const file = new File(uri);
  if (!file.exists) return `${asset.filename} could not be read.`;
  if (file.size > MAX_BYTES) return `${asset.filename} is bigger than 8 GB.`;
  const parts: Part[] = [
    { file, name: asset.filename, mime, hash: await file.digest("SHA-256") },
  ];
  if (info.pairedVideoAsset) {
    const video = await getAssetInfoAsync(info.pairedVideoAsset);
    const videoFile = video.localUri ? new File(video.localUri) : null;
    if (videoFile?.exists) {
      const name = liveVideoName(asset.filename, video.filename);
      parts.push({
        file: videoFile,
        name,
        mime: mimeOf(name) ?? "video/quicktime",
        hash: await videoFile.digest("SHA-256"),
      });
    }
  }
  return parts;
}

// iOS sends background uploads from a system process that cannot read the photo library's own
// folders. A copy in the app's cache can, so iOS uploads that copy. It needs room for it.
function uploadCopy(part: Part) {
  if (Platform.OS !== "ios") return null;
  if (Paths.availableDiskSpace < part.file.size + 500 * 1024 ** 2) return null;
  const copy = new File(Paths.cache, `upload-${part.hash}`);
  if (copy.exists) copy.delete();
  part.file.copySync(copy);
  return copy;
}

async function checkNetwork(wifiOnly: boolean) {
  const network = await getNetworkStateAsync();
  if (network.isConnected === false) {
    publish({ phase: "offline" });
    throw new Stop();
  }
  if (!networkAllows(network.type, wifiOnly)) {
    publish({ phase: "waiting-wifi" });
    throw new Stop();
  }
}

async function sendPart(account: Account, asset: Asset, part: Part, pass: Pass) {
  publish({
    phase: "uploading",
    current: { name: part.name, sent: 0, size: part.file.size },
  });
  const copy = uploadCopy(part);
  try {
    const outcome = await uploadFile(
      account,
      {
        file: copy ?? part.file,
        name: part.name,
        mime: part.mime,
        takenAt: asset.creationTime || asset.modificationTime,
      },
      (sent) =>
        publish({
          current: { name: part.name, sent, size: part.file.size },
        }),
      pass.signal,
    );
    if (outcome.kind === "signed-out") throw new TokenRefused("Sign in again.");
    if (outcome.kind === "failed") {
      publish({ phase: "error", message: outcome.message });
      throw new Stop();
    }
    return outcome;
  } finally {
    if (copy?.exists) copy.delete();
  }
}

async function backUpBatch(account: Account, batch: Asset[], pass: Pass) {
  const ready: { asset: Asset; parts: Part[] }[] = [];
  for (const asset of batch) {
    if (pass.signal.aborted) throw new Stop();
    // A read that fails, like an iCloud download on a weak line, tries again in the next pass.
    const parts = await partsOf(asset).catch(() => null);
    if (!parts) continue;
    if (typeof parts === "string") {
      markRefused(asset.id, parts);
      publish({ waiting: Math.max(0, status.waiting - 1) });
      continue;
    }
    ready.push({ asset, parts });
  }
  const known = await knownHashes(
    account,
    ready.flatMap(({ parts }) => parts.map((part) => part.hash)),
  );
  for (const { asset, parts } of ready) {
    let refused: string | null = null;
    for (const part of parts) {
      if (known.has(part.hash)) continue;
      if (Date.now() > pass.until || pass.signal.aborted) throw new Stop();
      await checkNetwork(loadSettings().wifiOnly);
      const outcome = await sendPart(account, asset, part, pass);
      if (outcome.kind === "refused") refused = outcome.message;
      else publish({ sent: status.sent + 1 });
    }
    if (refused) markRefused(asset.id, refused);
    else markDone(asset.id, parts.map((part) => part.hash));
    publish({ waiting: Math.max(0, status.waiting - 1), current: null });
  }
  saveLedger();
}

let running: Promise<void> | null = null;

async function pass(options: Pass) {
  const account = await readAccount();
  if (!account) return;
  const settings = loadSettings();
  if (!settings.auto && !options.manual) {
    publish({ phase: "off", current: null });
    return;
  }
  const permission = await getPermissionsAsync(false, ["photo", "video"]);
  if (!permission.granted) {
    publish({ phase: "no-permission", current: null });
    return;
  }
  publish({
    phase: "scanning",
    message: null,
    sent: 0,
    limited: permission.accessPrivileges === "limited",
  });
  try {
    const assets = await allAssets();
    const pending = assets.filter((asset) => !isHandled(asset.id));
    publish({ total: assets.length, waiting: pending.length });
    if (pending.length) await checkNetwork(settings.wifiOnly);
    for (const batch of chunks(pending, BATCH)) {
      if (Date.now() > options.until) break;
      await backUpBatch(account, batch, options);
    }
    if (status.waiting === 0) markComplete();
    saveLedger();
    publish({ phase: "idle", current: null });
  } catch (error) {
    saveLedger();
    if (error instanceof TokenRefused) {
      await signOut(true);
      return;
    }
    if (error instanceof Stop) {
      // Offline, Wi-Fi and errors keep their own phase. Out of time is a plain stop.
      if (status.phase === "uploading" || status.phase === "scanning")
        publish({ phase: "idle", current: null });
      return;
    }
    publish({
      phase: "error",
      current: null,
      message:
        error instanceof Error ? error.message : "Backup stopped. It tries again soon.",
    });
  }
}

/** Runs one pass, or joins the one already running. */
export function runBackup(options: Pass) {
  running ??= pass(options)
    .catch((error: unknown) =>
      publish({
        phase: "error",
        current: null,
        message: error instanceof Error ? error.message : null,
      }),
    )
    .finally(() => {
      running = null;
    });
  return running;
}

/** The assets the ledger says are backed up, with their hashes. */
export function backedUpHashes(ids: string[]) {
  const out = new Map<string, string[]>();
  for (const id of ids) {
    const hashes = hashesOf(id);
    if (hashes) out.set(id, hashes);
  }
  return out;
}
