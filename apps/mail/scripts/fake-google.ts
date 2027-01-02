import { startFakeGoogle } from "~/features/google/testing/fake-google";

const url = new URL(process.env.GOOGLE_FAKE_URL ?? "http://127.0.0.1:3299");
await startFakeGoogle(Number(url.port));
console.info(`Fake Google: ${url.origin}`);
