import type { Guide } from "~/features/docs/guide-types";

const install = {
  title: "Install",
  code: { language: "sh", code: "npm install @soroi/sdk" },
};

export const fullstackGuides: Guide[] = [
  {
    id: "nextjs",
    name: "Next.js",
    group: "Full-stack",
    sdk: "js",
    summary:
      "App Router, Next.js 15.3 and later. Server, client and edge errors.",
    steps: [
      install,
      {
        title: "Add the DSN",
        code: {
          file: ".env.local",
          language: "sh",
          code: `ERRORS_DSN={DSN}
NEXT_PUBLIC_ERRORS_DSN={DSN}`,
        },
      },
      {
        title: "Catch server errors",
        text: "Next.js calls onRequestError for errors in server components, route handlers, server actions and middleware.",
        code: {
          file: "instrumentation.ts",
          language: "ts",
          code: `import * as Errors from "@soroi/sdk/errors";

export function register() {
  Errors.init({ dsn: process.env.ERRORS_DSN! });
}

export const onRequestError = Errors.captureRequestError;`,
        },
      },
      {
        title: "Catch browser errors",
        code: {
          file: "instrumentation-client.ts",
          language: "ts",
          code: `import * as Errors from "@soroi/sdk/errors";

Errors.init({ dsn: process.env.NEXT_PUBLIC_ERRORS_DSN! });`,
        },
      },
      {
        title: "Catch render errors",
        text: "Errors that reach the root error boundary. Do the same in any error.tsx you have.",
        code: {
          file: "app/global-error.tsx",
          language: "tsx",
          code: `"use client";

import * as Errors from "@soroi/sdk/errors";
import { useEffect } from "react";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Errors.captureException(error);
  }, [error]);

  return (
    <html>
      <body>
        <h2>Something went wrong.</h2>
      </body>
    </html>
  );
}`,
        },
      },
    ],
  },
  {
    id: "tanstack-start",
    name: "TanStack Start",
    group: "Full-stack",
    sdk: "js",
    summary: "Server functions, loaders, API routes and the browser.",
    steps: [
      install,
      {
        title: "Add the DSN",
        text: "One value for both sides: Vite gives VITE_ variables to the browser too.",
        code: { file: ".env", language: "sh", code: "VITE_ERRORS_DSN={DSN}" },
      },
      {
        title: "Start Soroi Monitor and catch server errors",
        text: "src/start.ts runs on the server and in the browser. The request middleware sends errors from API routes and SSR. The function middleware sends errors from server functions. Keep the CSRF middleware: a custom list replaces the default one.",
        code: {
          file: "src/start.ts",
          language: "ts",
          code: `import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import * as Errors from "@soroi/sdk/errors";

Errors.init({ dsn: import.meta.env.VITE_ERRORS_DSN });

const errorsRequestMiddleware = createMiddleware().server(async ({ next, request }) => {
  try {
    return await next();
  } catch (error) {
    Errors.captureException(error, { request });
    throw error;
  }
});

const errorsFunctionMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    Errors.captureException(error);
    throw error;
  }
});

export const startInstance = createStart(() => ({
  requestMiddleware: [
    createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === "serverFn" }),
    errorsRequestMiddleware,
  ],
  functionMiddleware: [errorsFunctionMiddleware],
}));`,
        },
      },
      {
        title: "Catch loader and render errors",
        text: "The router shows these in an error component, so they never reach the window. defaultOnCatch sends them. It runs only for routes with an error component, so set a default one too.",
        code: {
          file: "src/router.tsx",
          language: "tsx",
          code: `import { createRouter, ErrorComponent } from "@tanstack/react-router";
import * as Errors from "@soroi/sdk/errors";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    defaultErrorComponent: ErrorComponent,
    defaultOnCatch: (error) => Errors.captureException(error),
  });
}`,
        },
      },
    ],
  },
  {
    id: "nuxt",
    name: "Nuxt",
    group: "Full-stack",
    sdk: "js",
    summary: "Nuxt 3 and 4: Vue errors and Nitro server errors.",
    steps: [
      install,
      {
        title: "Add the DSN",
        code: {
          file: "nuxt.config.ts",
          language: "ts",
          code: `export default defineNuxtConfig({
  runtimeConfig: {
    public: { errorsDsn: "{DSN}" },
  },
});`,
        },
      },
      {
        title: "Catch Vue errors",
        code: {
          file: "plugins/soroi-monitor.ts",
          language: "ts",
          code: `import * as Errors from "@soroi/sdk/errors";

export default defineNuxtPlugin((nuxtApp) => {
  Errors.init({ dsn: useRuntimeConfig().public.errorsDsn });
  nuxtApp.hook("vue:error", (error) => Errors.captureException(error));
  nuxtApp.hook("app:error", (error) => Errors.captureException(error));
});`,
        },
      },
      {
        title: "Catch server errors",
        code: {
          file: "server/plugins/soroi-monitor.ts",
          language: "ts",
          code: `import * as Errors from "@soroi/sdk/errors";

export default defineNitroPlugin((nitroApp) => {
  Errors.init({ dsn: useRuntimeConfig().public.errorsDsn });
  nitroApp.hooks.hook("error", (error, { event }) => {
    Errors.captureException(error, { request: event?.node.req });
  });
});`,
        },
      },
    ],
  },
  {
    id: "sveltekit",
    name: "SvelteKit",
    group: "Full-stack",
    sdk: "js",
    summary: "SvelteKit 2: server and browser hooks.",
    steps: [
      install,
      {
        title: "Add the DSN",
        code: {
          file: ".env",
          language: "sh",
          code: "PUBLIC_ERRORS_DSN={DSN}",
        },
      },
      {
        title: "Catch server errors",
        code: {
          file: "src/hooks.server.ts",
          language: "ts",
          code: `import type { HandleServerError } from "@sveltejs/kit";
import { PUBLIC_ERRORS_DSN } from "$env/static/public";
import * as Errors from "@soroi/sdk/errors";

Errors.init({ dsn: PUBLIC_ERRORS_DSN });

export const handleError: HandleServerError = ({ error, event, status }) => {
  if (status !== 404) Errors.captureException(error, { request: event.request });
};`,
        },
      },
      {
        title: "Catch browser errors",
        code: {
          file: "src/hooks.client.ts",
          language: "ts",
          code: `import type { HandleClientError } from "@sveltejs/kit";
import { PUBLIC_ERRORS_DSN } from "$env/static/public";
import * as Errors from "@soroi/sdk/errors";

Errors.init({ dsn: PUBLIC_ERRORS_DSN });

export const handleError: HandleClientError = ({ error, status }) => {
  if (status !== 404) Errors.captureException(error);
};`,
        },
      },
    ],
  },
  {
    id: "react-router",
    name: "React Router / Remix",
    group: "Full-stack",
    sdk: "js",
    summary: "React Router 7 framework mode. Remix 2 works the same way.",
    steps: [
      install,
      {
        title: "Catch server errors",
        text: "No entry.server.tsx yet? Run npx react-router reveal.",
        code: {
          file: "app/entry.server.tsx",
          language: "tsx",
          code: `import * as Errors from "@soroi/sdk/errors";

Errors.init({ dsn: process.env.ERRORS_DSN! });

export function handleError(error: unknown, { request }: { request: Request }) {
  if (!request.signal.aborted) Errors.captureException(error, { request });
}

// ...the rest of the file stays as it is`,
        },
      },
      {
        title: "Catch browser errors",
        code: {
          file: "app/root.tsx",
          language: "tsx",
          code: `import * as Errors from "@soroi/sdk/errors";
import { useEffect } from "react";
import { isRouteErrorResponse, useRouteError } from "react-router";

if (typeof window !== "undefined") {
  Errors.init({ dsn: import.meta.env.VITE_ERRORS_DSN });
}

export function ErrorBoundary() {
  const error = useRouteError();
  useEffect(() => {
    if (!isRouteErrorResponse(error)) Errors.captureException(error);
  }, [error]);
  return <h1>Something went wrong.</h1>;
}`,
        },
      },
      {
        title: "Add the DSN",
        code: {
          file: ".env",
          language: "sh",
          code: `ERRORS_DSN={DSN}
VITE_ERRORS_DSN={DSN}`,
        },
      },
    ],
  },
  {
    id: "astro",
    name: "Astro",
    group: "Full-stack",
    sdk: "js",
    summary: "Server-rendered pages and the browser.",
    steps: [
      install,
      {
        title: "Catch server errors",
        code: {
          file: "src/middleware.ts",
          language: "ts",
          code: `import { defineMiddleware } from "astro:middleware";
import * as Errors from "@soroi/sdk/errors";

Errors.init({ dsn: import.meta.env.PUBLIC_ERRORS_DSN });

export const onRequest = defineMiddleware(async (context, next) => {
  try {
    return await next();
  } catch (error) {
    Errors.captureException(error, { request: context.request });
    throw error;
  }
});`,
        },
      },
      {
        title: "Catch browser errors",
        text: "Add this to the layout that every page uses.",
        code: {
          file: "src/layouts/Layout.astro",
          language: "html",
          code: `<script>
  import * as Errors from "@soroi/sdk/errors";
  Errors.init({ dsn: import.meta.env.PUBLIC_ERRORS_DSN });
</script>`,
        },
      },
      {
        title: "Add the DSN",
        code: { file: ".env", language: "sh", code: "PUBLIC_ERRORS_DSN={DSN}" },
      },
    ],
  },
];
