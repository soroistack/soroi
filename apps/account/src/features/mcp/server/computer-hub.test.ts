import assert from "node:assert/strict";
import { test } from "node:test";
import {
  answerRequest,
  askComputer,
  dropComputer,
  isOnline,
  nextRequests,
} from "~/features/mcp/server/computer-hub";

const request = {
  tool: "pdf_read",
  arguments: { path: "/home/mari/Documents/leping.pdf" },
  access: "read" as const,
  agent: "Claude",
};
const result = {
  content: [{ type: "text" as const, text: "Leping" }],
  isError: false,
};
const open = () => new AbortController().signal;

test("a call reaches the waiting computer and its answer comes back", async () => {
  // The first call ends at once, so the computer knows that it is connected.
  assert.deepEqual(await nextRequests("mari", open()), []);
  const next = nextRequests("mari", open());
  const answer = askComputer("mari", request);
  const [got] = await next;
  assert.equal(got?.tool, "pdf_read");
  // Another computer cannot answer it.
  assert.equal(answerRequest("jaan", got!.id, result), false);
  assert.equal(answerRequest("mari", got!.id, result), true);
  assert.deepEqual(await answer, result);
  assert.equal(answerRequest("mari", got!.id, result), false);
});

test("a computer that never called is offline", async () => {
  assert.equal(isOnline("liis"), false);
  assert.equal(await askComputer("liis", request), null);
});

test("a cut-off call loses no request", async () => {
  await nextRequests("priit", open());
  const cut = new AbortController();
  const first = nextRequests("priit", cut.signal);
  cut.abort();
  assert.deepEqual(await first, []);
  const answer = askComputer("priit", request);
  const [got] = await nextRequests("priit", open());
  answerRequest("priit", got!.id, result);
  assert.deepEqual(await answer, result);
});

test("a request without an answer ends, and does not run later", async () => {
  await nextRequests("anu", open());
  assert.equal(await askComputer("anu", request, 5), null);
  assert.deepEqual(await nextRequests("anu", open(), 5), []);
});

test("cutting the access ends the open call", async () => {
  await nextRequests("kati", open());
  const next = nextRequests("kati", open());
  dropComputer("kati");
  assert.deepEqual(await next, []);
  assert.equal(isOnline("kati"), false);
});
