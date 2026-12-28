import { suiteRuntime } from "@soroi/suite/runtime";

// The domain the suite runs under, for links to the other apps. Local dev uses <app>.soroi.localhost.
// It is a run-time setting (SOROI_DOMAIN), so self-hosted copies can use the public image.
export const SOROI_DOMAIN = suiteRuntime.domain;
