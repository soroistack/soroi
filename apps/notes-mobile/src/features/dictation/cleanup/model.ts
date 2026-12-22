import { Directory, File, Paths } from "expo-file-system";
import { InferenceSession, Tensor } from "onnxruntime-react-native";

import type { TokenizerFile } from "./tokenizer";
import { cleanText } from "./clean-text";
import { createTokenizer } from "./tokenizer";

// The tagger is too big for the app bundle, so the phone downloads it once, on the first dictation.
// A new model gets a new version, and the old files are deleted.
const VERSION = "1";
const BASE = `https://github.com/soroistack/soroi/releases/download/dictation-cleanup-${VERSION}`;
const FILES = {
  model: { name: "model.onnx", bytes: 57_087_018 },
  tokenizer: { name: "cleanup-tokenizer.json", bytes: 1_449_878 },
};
const root = new Directory(Paths.document, "dictation-cleanup");
const dir = new Directory(root, VERSION);
// A dictation never waits longer than this for the model. It pastes as heard instead.
const TIME_LIMIT_MS = 2000;

type Loaded = {
  session: InferenceSession;
  tokenizer: ReturnType<typeof createTokenizer>;
};
let loading: Promise<Loaded> | null = null;

async function download() {
  if (root.exists) {
    for (const old of root.list()) {
      if (old.name !== VERSION) old.delete();
    }
  }
  if (!dir.exists) dir.create({ intermediates: true });
  for (const { name, bytes } of Object.values(FILES)) {
    const file = new File(dir, name);
    if (file.exists && file.size === bytes) continue;
    const part = new File(dir, `${name}.part`);
    if (part.exists) part.delete();
    await File.downloadFileAsync(`${BASE}/${name}`, part);
    if (part.size !== bytes) {
      part.delete();
      throw new Error(`Cleanup model download broke: ${name}`);
    }
    if (file.exists) file.delete();
    part.move(file);
  }
}

async function load(): Promise<Loaded> {
  await download();
  const tokenizerFile = JSON.parse(
    await new File(dir, FILES.tokenizer.name).text(),
  ) as TokenizerFile;
  const session = await InferenceSession.create(
    new File(dir, FILES.model.name).uri,
  );
  return { session, tokenizer: createTokenizer(tokenizerFile) };
}

/** Starts the download and model load early, so the first cleanup does not wait for it. */
export function prepareCleanup() {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

async function run(text: string) {
  const { session, tokenizer } = await prepareCleanup();
  return cleanText(text, tokenizer, async (ids) => {
    const shape = [1, ids.length];
    const result = await session.run({
      input_ids: new Tensor(
        "int64",
        BigInt64Array.from(ids.map(BigInt)),
        shape,
      ),
      attention_mask: new Tensor(
        "int64",
        BigInt64Array.from(ids.map(() => 1n)),
        shape,
      ),
    });
    return Array.from(result.delete!.data as Float32Array);
  });
}

/**
 * The dictation without filler words, restarts and spoken corrections ("tuesday, no wait,
 * wednesday" gives "wednesday"). Gives the text as heard when the model is missing, fails or is slow.
 */
export async function cleanDictation(text: string): Promise<string> {
  const late = new Promise<string>((resolve) =>
    setTimeout(() => resolve(text), TIME_LIMIT_MS),
  );
  return Promise.race([run(text).catch(() => text), late]);
}
