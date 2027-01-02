import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { checkHeaders, isSealed, keysFromEnv, openBytes, openJson, openText, sealBytes, sealJson, sealText } from "./index";
import type { Stored } from "./index";

const SETTING = "TEST_ENCRYPTION_KEYS";
const newKey = () => randomBytes(32).toString("base64");
const from = (value?: string, APP_ENV = "production") => keysFromEnv({ APP_ENV, [SETTING]: value }, SETTING);
const raw = (value: Stored<string>) => value as unknown as string;
const asStored = (value: string) => value as unknown as Stored<string>;

const oldKey = newKey();
const key = newKey();
const keys = from(key);
const column = "notes.page.title";
const id = randomUUID();

test("text, JSON and bytes come back as they were", () => {
  const title = sealText(keys, column, id, "Õhtusöök kell 7 🍝");
  assert.ok(!raw(title).includes("htus"));
  assert.equal(openText(keys, column, id, title), "Õhtusöök kell 7 🍝");
  const doc = { type: "doc", content: [{ type: "text", text: 'a\n"b" C:\\new' }] };
  assert.deepEqual(openJson(keys, column, id, sealJson(keys, column, id, doc)), doc);
  const bytes = randomBytes(5000);
  const sealed = sealBytes(keys, column, id, bytes);
  assert.ok(isSealed(sealed));
  assert.deepEqual(openBytes(keys, column, id, sealed), bytes);
  assert.equal(raw(sealText(keys, column, id, "")), "");
});

test("the same text is sealed differently every time", () => {
  assert.notEqual(raw(sealText(keys, column, id, "x")), raw(sealText(keys, column, id, "x")));
});

test("plain values from before stay readable", () => {
  assert.equal(openText(keys, column, id, asStored("Old title")), "Old title");
  const doc = { type: "doc" };
  assert.deepEqual(openJson(keys, column, id, doc as unknown as Stored<typeof doc>), doc);
});

test("a changed value, another row or another column does not open", () => {
  const sealed = raw(sealText(keys, column, id, "Salary 4100"));
  const at = sealed.length - 4;
  const changed = sealed.slice(0, at) + (sealed[at] === "A" ? "B" : "A") + sealed.slice(at + 1);
  assert.throws(() => openText(keys, column, id, asStored(changed)), /changed or damaged/);
  assert.throws(() => openText(keys, column, id, asStored(sealed.slice(0, 30))), /changed or damaged/);
  assert.throws(() => openText(keys, column, randomUUID(), asStored(sealed)), /changed or damaged/);
  assert.throws(() => openText(keys, "notes.page.text", id, asStored(sealed)), /changed or damaged/);
});

test("a wrong key does not open, and the start check names it", () => {
  const sealed = sealText(from(oldKey), column, id, "Hidden");
  assert.throws(() => openText(keys, column, id, sealed), /No key in TEST_ENCRYPTION_KEYS/);
  assert.throws(() => checkHeaders(keys, [raw(sealed).slice(0, 16)]), /misses a key/);
  checkHeaders(from(`${key},${oldKey}`), [raw(sealed).slice(0, 16)]);
});

test("rotation writes with the first key and reads both", () => {
  const both = from(`${key},${oldKey}`);
  const before = sealText(from(oldKey), column, id, "Before");
  assert.equal(openText(both, column, id, before), "Before");
  assert.equal(openText(keys, column, id, sealText(both, column, id, "After")), "After");
});

test("plain mode writes plain text, reads sealed values and still protects a title that looks sealed", () => {
  const plain = from(`plain,${key}`);
  assert.equal(raw(sealText(plain, column, id, "Hello")), "Hello");
  assert.equal(openText(plain, column, id, sealText(keys, column, id, "Hello")), "Hello");
  const trick = "enc:v1:00000000:AAAA";
  assert.equal(openText(plain, column, id, sealText(plain, column, id, trick)), trick);
});

test("characters that Postgres refuses are dropped", () => {
  const bad = `a${String.fromCharCode(0)}b${String.fromCharCode(0xd83d)}`;
  assert.equal(openText(keys, column, id, sealText(keys, column, id, bad)), "ab");
  assert.deepEqual(openJson(keys, column, id, sealJson(keys, column, id, { text: `${bad} 😀` })), { text: "ab 😀" });
});

test("only development and tests start without a key, and errors never show a key", () => {
  assert.throws(() => from(undefined), /is not set/);
  assert.throws(() => from("plain"), /is not set/);
  assert.throws(() => keysFromEnv({}, SETTING), /is not set/);
  assert.equal(from(undefined, "development").write, null);
  const short = randomBytes(16).toString("base64");
  assert.throws(() => from(short), (error: Error) => /not 32 bytes/.test(error.message) && !error.message.includes(short));
});
