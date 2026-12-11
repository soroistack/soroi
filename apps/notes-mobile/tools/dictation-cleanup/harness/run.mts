// Runs the app's cleanup code (tokenizer + chunks + keepWords) on the exported ONNX model.
// usage: tsx run.ts <export-dir> <eval.jsonl> [python-ids.jsonl]
import { readFileSync } from "node:fs";
import * as ort from "onnxruntime-node";
const SRC = new URL("../../../src/features/dictation/cleanup", import.meta.url)
  .pathname;
const { createTokenizer } = await import(`${SRC}/tokenizer.ts`);
const { cleanText } = await import(`${SRC}/clean-text.ts`);
const { keepWords } = await import(`${SRC}/edit.ts`);

const [dir, evalPath, idsPath] = process.argv.slice(2);
const tokenizer = createTokenizer(
  JSON.parse(readFileSync(`${dir}/cleanup-tokenizer.json`, "utf8")),
);
const session = await ort.InferenceSession.create(`${dir}/model.onnx`);
const rows = readFileSync(evalPath!, "utf8")
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l));

if (idsPath) {
  const expected = readFileSync(idsPath, "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
  let bad = 0;
  expected.forEach((e: { word: string; ids: number[] }) => {
    const got = tokenizer.word(e.word);
    if (JSON.stringify(got) !== JSON.stringify(e.ids)) {
      if (bad++ < 5) console.log("token mismatch", e.word, got, e.ids);
    }
  });
  console.log(
    `tokenizer parity: ${expected.length - bad}/${expected.length} words match`,
  );
}

const run = async (ids: number[]) => {
  const shape = [1, ids.length];
  const out = await session.run({
    input_ids: new ort.Tensor(
      "int64",
      BigInt64Array.from(ids.map(BigInt)),
      shape,
    ),
    attention_mask: new ort.Tensor(
      "int64",
      BigInt64Array.from(ids.map(() => 1n)),
      shape,
    ),
  });
  return Array.from(out.delete!.data as Float32Array);
};

const stats: Record<
  string,
  { n: number; ok: number; traps: number; trapOk: number }
> = {};
let ms = 0;
const misses: string[] = [];
for (const r of rows) {
  const text = r.words.join(" ");
  const want = keepWords(
    r.words,
    r.labels.map((l: number) => l),
  );
  const t = performance.now();
  const got = await cleanText(text, tokenizer, run);
  ms += performance.now() - t;
  for (const g of ["all", r.lang, `${r.lang}-${r.style}`]) {
    const s = (stats[g] ??= { n: 0, ok: 0, traps: 0, trapOk: 0 });
    s.n++;
    s.ok += Number(got === want);
    if (r.trap) {
      s.traps++;
      s.trapOk += Number(got === text);
    }
  }
  if (got !== want && r.style === "punct" && misses.length < 25)
    misses.push(`IN:   ${text}\nWANT: ${want}\nGOT:  ${got}\n`);
}
for (const [g, s] of Object.entries(stats)) {
  console.log(
    `${g.padEnd(9)} exact ${(s.ok / s.n).toFixed(3)} (${s.ok}/${s.n})  traps kept ${s.trapOk}/${s.traps}`,
  );
}
console.log(`avg ${(ms / rows.length).toFixed(1)} ms per dictation`);
console.log(misses.join("\n"));
