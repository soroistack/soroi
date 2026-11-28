import { createEncryption } from "~/platform/encryption";
import { env } from "~/platform/env";

export const secrets = createEncryption(env.ENCRYPTION_KEYS);
