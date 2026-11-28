import type { Guide } from "~/features/docs/guide-types";

const install = {
  title: "Install",
  code: { language: "sh", code: "npm install @hibi/js" },
};

const env = {
  title: "Add the DSN",
  code: { file: ".env", language: "sh", code: "HIBI_DSN={DSN}" },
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
        title: "Start Hibi first",
        text: "Put it at the top of the entry file. Uncaught errors and unhandled promise rejections are sent, then the process exits like it would without Hibi.",
        code: {
          file: "index.js",
          language: "js",
          code: `import * as Hibi from "@hibi/js";

Hibi.init({ dsn: process.env.HIBI_DSN });`,
        },
      },
      {
        title: "Send errors that you catch",
        code: {
          language: "js",
          code: `try {
  await chargeCard(order);
} catch (error) {
  Hibi.captureException(error, { tags: { orderId: String(order.id) } });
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
          code: `import * as Hibi from "@hibi/js";
import express from "express";

Hibi.init({ dsn: process.env.HIBI_DSN });

const app = express();
// ...routes

app.use(Hibi.expressErrorHandler());`,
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
          code: `import * as Hibi from "@hibi/js";
import Fastify from "fastify";

Hibi.init({ dsn: process.env.HIBI_DSN });

const app = Fastify();
app.addHook("onError", async (request, reply, error) => {
  if ((error.statusCode ?? 500) >= 500) {
    Hibi.captureException(error, { request: request.raw });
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
          file: "src/hibi.filter.ts",
          language: "ts",
          code: `import { ArgumentsHost, Catch, HttpException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import * as Hibi from "@hibi/js";

@Catch()
export class HibiFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    if (!(exception instanceof HttpException) || exception.getStatus() >= 500) {
      Hibi.captureException(exception, { request: host.switchToHttp().getRequest() });
    }
    super.catch(exception, host);
  }
}`,
        },
      },
      {
        title: "Start Hibi and use the filter",
        code: {
          file: "src/main.ts",
          language: "ts",
          code: `import { HttpAdapterHost, NestFactory } from "@nestjs/core";
import * as Hibi from "@hibi/js";
import { AppModule } from "./app.module";
import { HibiFilter } from "./hibi.filter";

Hibi.init({ dsn: process.env.HIBI_DSN! });

const app = await NestFactory.create(AppModule);
app.useGlobalFilters(new HibiFilter(app.get(HttpAdapterHost).httpAdapter));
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
          code: `import * as Hibi from "@hibi/js";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";

Hibi.init({ dsn: "{DSN}" });

const app = new Hono();

app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse();
  Hibi.captureException(error, { request: c.req.raw });
  c.executionCtx?.waitUntil?.(Hibi.flush());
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
      { title: "Install", code: { language: "sh", code: "bun add @hibi/js" } },
      env,
      {
        title: "Start Hibi and send server errors",
        code: {
          file: "server.ts",
          language: "ts",
          code: `import * as Hibi from "@hibi/js";

Hibi.init({ dsn: process.env.HIBI_DSN! });

Bun.serve({
  fetch: Hibi.wrapHandler(async (request) => {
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
