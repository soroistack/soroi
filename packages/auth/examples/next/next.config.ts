import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const config: NextConfig = {
  // The workspace package lives outside this folder.
  turbopack: { root: fileURLToPath(new URL("../..", import.meta.url)) },
  agentRules: false,
  // Test switch: lets a forged Origin past Next's own server action check, so the package's check runs.
  ...(process.env.ALLOW_EVIL_ORIGIN ? { experimental: { serverActions: { allowedOrigins: ["evil.example"] } } } : {}),
};

export default config;
