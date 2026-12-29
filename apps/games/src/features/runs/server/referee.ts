import { resolve } from "node:path";
import { Worker } from "node:worker_threads";

// The game's own physics as WebAssembly (crates/referee of the game). It drives a sent run again.
// It works beside the web server, because making the track of the day takes seconds.
const WORKER = `
const { parentPort, workerData } = require("node:worker_threads");
const { readFileSync } = require("node:fs");
const module_ = new WebAssembly.Module(readFileSync(workerData));
let game;
const start = () => { game = new WebAssembly.Instance(module_, {}).exports; };
start();
parentPort.on("message", ({ id, text, today }) => {
  let result;
  try {
    const bytes = new TextEncoder().encode(text);
    const at = game.room(bytes.length);
    new Uint8Array(game.memory.buffer).set(bytes, at);
    result = game.judge(today);
  } catch {
    result = -1;
    start();
  }
  parentPort.postMessage({ id, result });
});
`;

const LONGEST_MS = 120_000;
const DAY_MS = 86_400_000;

let worker: Worker | null = null;
let next = 0;
const waiting = new Map<number, (result: number) => void>();

function stop() {
  void worker?.terminate();
  worker = null;
  for (const answer of waiting.values()) answer(-1);
  waiting.clear();
}

function running() {
  if (worker) return worker;
  worker = new Worker(WORKER, {
    eval: true,
    workerData: resolve("referee/tenths.wasm"),
  });
  worker.unref();
  worker.on("message", ({ id, result }: { id: number; result: number }) => {
    waiting.get(id)?.(result);
    waiting.delete(id);
  });
  worker.on("error", (error) => {
    console.error("Referee stopped", error);
    stop();
  });
  return worker;
}

/** The time of a run in milliseconds when driving it again gives that time, else null. */
export async function judge(text: string, now = Date.now()) {
  if (waiting.size >= 50) return null;
  const id = next++;
  const result = await new Promise<number>((answer) => {
    waiting.set(id, answer);
    running().postMessage({ id, text, today: Math.floor(now / DAY_MS) });
    setTimeout(() => {
      if (waiting.has(id)) stop();
    }, LONGEST_MS).unref();
  });
  return result > 0 ? result : null;
}
