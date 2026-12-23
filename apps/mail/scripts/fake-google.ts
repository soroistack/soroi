import { startFakeGoogle } from "~/features/google/testing/fake-google";

// Google for local work: the consent page, the tokens and the send call of the Gmail API.
// What Mail sends shows on its first page.
const url = new URL(process.env.GOOGLE_FAKE_URL ?? "http://127.0.0.1:3299");
await startFakeGoogle(Number(url.port));
console.info(`Fake Google: ${url.origin}`);
