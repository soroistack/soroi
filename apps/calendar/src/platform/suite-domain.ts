// The domain the suite runs under, for links to the other apps. Local dev uses <app>.soroi.localhost.
// import.meta.env is missing in plain Node scripts (migrations, seeds), hence the optional chain.
const viteEnv = import.meta.env as { VITE_SOROI_DOMAIN?: string } | undefined;

export const SOROI_DOMAIN = viteEnv?.VITE_SOROI_DOMAIN ?? "soroi.localhost";
