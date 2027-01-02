import type { Guide } from "~/features/docs/guide-types";

const install = {
  title: "Install",
  code: { language: "sh", code: "npm install @soroi/sdk" },
};

const env = {
  title: "Add the DSN",
  code: { file: ".env", language: "sh", code: "ERRORS_DSN={DSN}" },
};

export const serverJsGuides: Guide[] = [
  {
    id: "node",
    name: "Node.js",
    group: "Node and Bun",
    sdk: "js",
    summary: "Any Node app, script or worker.",
    steps: [
      install,
      env,
      {
        title: "Start Soroi Monitor first",
        text: "Put it at the top of the entry file. Uncaught errors and unhandled promise rejections are sent, then the process exits like it would without Soroi Monitor.",
        code: {
          file: "index.js",
          language: "js",
          code: `import * as Errors from "@soroi/sdk/errors";

Errors.init({ dsn: process.env.ERRORS_DSN });`,
        },
      },
      {
        title: "Send errors that you catch",
        code: {
          language: "js",
          code: `try {
  await chargeCard(order);
} catch (error) {
  Errors.captureException(error, { tags: { orderId: String(order.id) } });
}`,
        },
      },
    ],
  },
  {
    id: "express",
    name: "Express",
    group: "Node and Bun",
    sdk: "js",
    summary: "Express 4 and 5.",
    steps: [
      install,
      env,
      {
        title: "Add the error handler",
        text: "Add it after all routes and before your own error handlers.",
        code: {
          file: "app.js",
          language: "js",
          code: `import * as Errors from "@soroi/sdk/errors";
import express from "express";

Errors.init({ dsn: process.env.ERRORS_DSN });

const app = express();
// ...routes

app.use(Errors.expressErrorHandler());`,
        },
      },
    ],
  },
  {
    id: "fastify",
    name: "Fastify",
    group: "Node and Bun",
    sdk: "js",
    summary: "Fastify 4 and 5.",
    steps: [
      install,
      env,
      {
        title: "Add the onError hook",
        code: {
          file: "server.js",
          language: "js",
          code: `import * as Errors from "@soroi/sdk/errors";
import Fastify from "fastify";

Errors.init({ dsn: process.env.ERRORS_DSN });

const app = Fastify();
app.addHook("onError", async (request, reply, error) => {
  if ((error.statusCode ?? 500) >= 500) {
    Errors.captureException(error, { request: request.raw });
  }
});`,
        },
      },
    ],
  },
  {
    id: "nestjs",
    name: "NestJS",
    group: "Node and Bun",
    sdk: "js",
    summary: "A global exception filter.",
    steps: [
      install,
      env,
      {
        title: "Add the filter",
        code: {
          file: "src/soroi-monitor.filter.ts",
          language: "ts",
          code: `import { ArgumentsHost, Catch, HttpException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import * as Errors from "@soroi/sdk/errors";

@Catch()
export class SoroiMonitorFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    if (!(exception instanceof HttpException) || exception.getStatus() >= 500) {
      Errors.captureException(exception, { request: host.switchToHttp().getRequest() });
    }
    super.catch(exception, host);
  }
}`,
        },
      },
      {
        title: "Start Soroi Monitor and use the filter",
        code: {
          file: "src/main.ts",
          language: "ts",
          code: `import { HttpAdapterHost, NestFactory } from "@nestjs/core";
import * as Errors from "@soroi/sdk/errors";
import { AppModule } from "./app.module";
import { SoroiMonitorFilter } from "./soroi-monitor.filter";

Errors.init({ dsn: process.env.ERRORS_DSN! });

const app = await NestFactory.create(AppModule);
app.useGlobalFilters(new SoroiMonitorFilter(app.get(HttpAdapterHost).httpAdapter));
await app.listen(3000);`,
        },
      },
    ],
  },
  {
    id: "hono",
    name: "Hono",
    group: "Node and Bun",
    sdk: "js",
    summary: "Node, Bun, Deno and Cloudflare Workers.",
    steps: [
      install,
      {
        title: "Add onError",
        text: "On Cloudflare Workers the request ends before the event is sent. waitUntil keeps it alive.",
        code: {
          file: "src/index.ts",
          language: "ts",
          code: `import * as Errors from "@soroi/sdk/errors";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";

Errors.init({ dsn: "{DSN}" });

const app = new Hono();

app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse();
  Errors.captureException(error, { request: c.req.raw });
  c.executionCtx?.waitUntil?.(Errors.flush());
  return c.text("Internal Server Error", 500);
});`,
        },
      },
    ],
  },
  {
    id: "bun",
    name: "Bun",
    group: "Node and Bun",
    sdk: "js",
    summary: "Bun.serve and Bun scripts.",
    steps: [
      { title: "Install", code: { language: "sh", code: "bun add soroi" } },
      env,
      {
        title: "Start Soroi Monitor and send server errors",
        code: {
          file: "server.ts",
          language: "ts",
          code: `import * as Errors from "@soroi/sdk/errors";

Errors.init({ dsn: process.env.ERRORS_DSN! });

Bun.serve({
  fetch: Errors.wrapHandler(async (request) => {
    return new Response("Hello");
  }),
  error(error) {
    return new Response("Internal Server Error", { status: 500 });
  },
});`,
        },
      },
    ],
  },
];
