import { createServer } from "node:http";
import {
  createFakeS3,
  FAKE_S3_ACCESS_KEY,
  FAKE_S3_SECRET_KEY,
} from "~/providers/object-storage/fake/fake-s3";

// Dev server for app buckets. Run `pnpm s3:fake`, then set APP_BUCKETS_S3_DEV_ENDPOINT=http://localhost:4020
// and the APP_BUCKETS_S3_* keys to the ones printed below. It forgets every bucket on restart.
const port = Number(process.argv[2] ?? 4020);
const fake = createFakeS3();

createServer(fake.listener).listen(port, () => {
  console.log(`Fake Object Storage on http://localhost:${port}`);
  console.log(
    `Access key ${FAKE_S3_ACCESS_KEY}, secret key ${FAKE_S3_SECRET_KEY}`,
  );
});
