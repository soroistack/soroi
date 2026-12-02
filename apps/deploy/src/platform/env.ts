import "@tanstack/react-start/server-only";
import { parseServerEnv } from "~/platform/env-schema";

// Server env. Browser code reads its VITE_* values from `~/platform/client-env`.
export const env = parseServerEnv(process.env);
