// Compile-only checks: tsc fails when a line marked @ts-expect-error compiles.
import { analytics } from "@soroi/sdk/analytics";
import { createSoroi } from "@soroi/sdk/client";
import { email } from "@soroi/sdk/email";
import { errors } from "@soroi/sdk/errors";
import { feedback } from "@soroi/sdk/feedback";
import { issues } from "@soroi/sdk/issues";
import { createSoroi as createServerSoroi } from "@soroi/sdk/server";

const client = createSoroi({ publicKey: "pk_123", use: [errors(), analytics(), feedback()] });
void client.feedback.send({ kind: "bug", message: "Checkout fails" });
client.errors.captureException(new Error("x"));
client.analytics.pageview();

// @ts-expect-error Server products are not in the client setup.
createSoroi({ publicKey: "pk_123", use: [errors(), email()] });

// @ts-expect-error Issues needs the secret key, so the client cannot use it.
createSoroi({ publicKey: "pk_123", use: [issues()] });

// @ts-expect-error A secret key never type-checks in client code.
createSoroi({ publicKey: "sk_live_123", use: [errors()] });

// @ts-expect-error The client has no option for the secret key.
createSoroi({ key: "sk_live_123", use: [errors()] });

// @ts-expect-error The client result has no email.
void client.email;

declare const fromEnv: string | undefined;
createSoroi({ publicKey: fromEnv, use: [analytics()] });

const server = createServerSoroi({
  key: process.env.SOROI_SECRET_KEY,
  use: [errors(), email({ name: "Acme" }), issues()],
});
void server.email.send({ to: "ann@example.com", subject: "Hi", text: "Hello" });
void server.issues.create({ team: "WEB", title: "Checkout fails", priority: "high" });
server.errors.captureException(new Error("x"));

// @ts-expect-error Analytics is not in use on this server.
void server.analytics;

// @ts-expect-error Unknown priority.
void server.issues.create({ team: "WEB", title: "x", priority: "p1" });
