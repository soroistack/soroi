// Kept apart from the guides, so the server can check a project's platform without loading the docs text.
export const PLATFORM_IDS = [
  "javascript",
  "react",
  "vue",
  "angular",
  "nextjs",
  "tanstack-start",
  "nuxt",
  "sveltekit",
  "react-router",
  "astro",
  "node",
  "express",
  "fastify",
  "nestjs",
  "hono",
  "bun",
  "php",
  "laravel",
  "symfony",
  "python",
  "django",
  "flask",
  "fastapi",
  "http",
] as const;

export type PlatformId = (typeof PLATFORM_IDS)[number];
