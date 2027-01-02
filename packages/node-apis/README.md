# Soroi APIs for Node

API docs inside your own Express, Fastify, Hono, NestJS or Next.js app. The package reads your routes, schemas, types and errors from your code, and shows the docs on a page of your app. No Soroi account, and nothing leaves your server.

```sh
npm install @soroi/apis
```

Add one line, start your app with `NODE_ENV=development` and open `/docs`. The page follows the code on every reload.

```ts
import { apis } from "@soroi/apis/express";
app.use("/docs", apis({ name: "Shop API" }));
```

```ts
import { apis } from "@soroi/apis/fastify";
app.register(apis, { prefix: "/docs", name: "Shop API" });
```

```ts
import { apis } from "@soroi/apis/hono";
app.route("/docs", apis({ name: "Shop API" }));
```

```ts
import { apis } from "@soroi/apis/nest";
const app = await NestFactory.create(AppModule);
apis(app, { path: "docs", name: "Shop API" });
```

```ts
import { apis } from "@soroi/apis/next";
export const GET = apis({ name: "Shop API" });
```

The Next.js file is `app/docs/[[...file]]/route.ts`. The package reads route handlers of the App Router.

## What it reads

| In your code | In the docs |
| --- | --- |
| Zod, Joi, Yup, Valibot, TypeBox and JSON schemas, class-validator classes | Inputs, their types, limits and allowed values |
| `req.query.page`, `req.body` and typed requests | Inputs without a schema |
| The types of what you send or return | The fields and an example of each answer |
| Thrown errors, your own error classes and your error handler | The errors, with your own messages |
| Middleware, hooks and guards that read a key | Sign-in |
| express-rate-limit, hono-rate-limiter and `@Throttle` | The rate limit |

It works with TypeScript and with plain JavaScript. None of your code runs, and no endpoint is called.

## Descriptions

The `/** */` comment of a route or its handler gives the name and the description. The same comment above a field describes that field. `//` comments stay private.

```ts
/**
 * Place an order.
 *
 * The order waits 15 minutes for its payment.
 *
 * @group Orders
 * @input delivery Where the driver brings it. Example: locker
 * @field status Changes to paid when the bank confirms.
 * @answer 409 {"message": "The shop is closed."}
 */
app.post("/orders", createOrder);
```

`@hidden` leaves a route out.

## Settings

| Key | What it does |
| --- | --- |
| `name`, `about` | The title and the text under it |
| `access` | `local` (default): only when `NODE_ENV` is `development` or `test`. `everybody`: public. A function that gets the request and returns true or false: your own rule |
| `routes` | Which routes are in the docs, like `/api/*`. `!/api/internal/*` leaves some out |
| `servers` | The addresses in the examples, like `[{ name: "Live", url: "https://shop.example.com" }]` |
| `signIn` | Where people get their key |
| `doc` | The saved docs, when your app has no file system |

## Production

Run this in your build, next to `package.json`. It saves the docs to `soroi-apis.json`, and your app reads the file from the folder it starts in.

```sh
npx soroi-apis build
```

Next.js copies the file to its output with this in `next.config.js`:

```js
outputFileTracingIncludes: { "/docs/*": ["./soroi-apis.json"] }
```

On Cloudflare Workers import the file and pass it: `apis({ name: "Shop API", access: "everybody", doc })`. Workers need the `nodejs_compat` flag.
