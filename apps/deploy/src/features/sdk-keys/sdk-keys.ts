import type { KeyProduct } from "@soroi/suite/project-keys";

export const SDK_KEY_PRODUCTS: {
  id: KeyProduct;
  label: string;
  help: string;
}[] = [
  {
    id: "errors",
    label: "Errors",
    help: "Crashes and user feedback. Public key.",
  },
  { id: "analytics", label: "Analytics", help: "Page views. Public key." },
  { id: "issues", label: "Issues", help: "Create issues. Secret key." },
  { id: "email", label: "Email", help: "Send e-mail. Secret key." },
];

export const SDK_PRODUCT_NAMES: Record<string, string> = Object.fromEntries(
  SDK_KEY_PRODUCTS.map((product) => [product.id, product.label]),
);

export const SDK_SERVER_CODE = `import { createSoroi } from "@soroi/sdk/server"
import { errors } from "@soroi/sdk/errors"
import { email } from "@soroi/sdk/email"

export const soroi = createSoroi({
  key: process.env.SOROI_SECRET_KEY,
  use: [errors(), email({ name: "Shop" })],
})`;

export const SDK_CLIENT_CODE = `import { createSoroi } from "@soroi/sdk/client"
import { errors } from "@soroi/sdk/errors"
import { analytics } from "@soroi/sdk/analytics"
import { feedback } from "@soroi/sdk/feedback"

export const soroi = createSoroi({
  publicKey: "pk_...",
  use: [errors(), analytics(), feedback()],
})`;

export const SDK_FEEDBACK_CODE = `import { soroi } from "./client"

await soroi.feedback.send({ kind: "bug", message, email })`;
