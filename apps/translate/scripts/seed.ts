// Dev seed: two people and a demo shop with history, a missing text and drafts. Run: pnpm seed
import { eq } from "drizzle-orm";
import { auth } from "~/features/accounts/server/auth";
import { user } from "~/features/accounts/server/auth-schema";
import { createApiToken } from "~/features/api-tokens/server/service";
import { project } from "~/features/projects/server/schema";
import { createProject } from "~/features/projects/server/service";
import { upsertTexts } from "~/features/sync/server/upsert-texts";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const PASSWORD = "copydeck-demo-2026";

async function ensureUser(name: string, email: string) {
  const [found] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email));
  if (found) return found.id;
  const created = await auth.api.signUpEmail({
    body: { name, email, password: PASSWORD },
  });
  return created.user.id;
}

async function main() {
  if (env.APP_ENV !== "development")
    throw new Error("The seed runs only with APP_ENV=development.");
  const mari = await ensureUser("Mari Maasikas", "mari@copydeck.test");
  const kaarel = await ensureUser("Kaarel Dev", "dev@copydeck.test");

  await db.delete(project).where(eq(project.slug, "demo-shop"));
  const created = await createProject(
    db,
    {
      name: "Demo shop",
      slug: "demo-shop",
      sourceLocale: "et",
      locales: [
        { code: "et", name: "Estonian" },
        { code: "en", name: "English" },
        { code: "ru", name: "Russian" },
      ],
    },
    kaarel,
  );
  if (!created.ok) throw new Error("Seed project exists");
  const projectId = created.project.id;
  const cli = {
    userId: kaarel,
    source: "cli" as const,
    tokenName: "Kaarel's laptop",
  };

  await upsertTexts(db, {
    projectId,
    actor: cli,
    message: "Imported the language files from the repo",
    overwrite: false,
    keys: [
      { key: "nav.home", values: { et: "Avaleht", en: "Home", ru: "Главная" } },
      {
        key: "nav.cart",
        values: { et: "Ostukorv", en: "Cart", ru: "Корзина" },
      },
      {
        key: "checkout.title",
        values: {
          et: "Vormista tellimus",
          en: "Checkout",
          ru: "Оформление заказа",
        },
      },
      {
        key: "checkout.pay_button",
        values: { et: "Maksa", en: "Pay", ru: "Оплатить" },
      },
      {
        key: "checkout.terms",
        values: {
          et: "Nõustun tingimustega",
          en: "I accept the terms",
          ru: "Я принимаю условия",
        },
      },
      {
        key: "product.add_to_cart",
        values: { et: "Lisa korvi", en: "Add to cart", ru: "В корзину" },
      },
      {
        key: "product.out_of_stock",
        values: { et: "Otsas", en: "Out of stock", ru: "Нет в наличии" },
      },
    ],
  });

  await upsertTexts(db, {
    projectId,
    actor: { userId: kaarel, source: "mcp", tokenName: "Claude" },
    message: "Added 3 translations for the delivery picker, task TSC-123",
    overwrite: true,
    keys: [
      {
        key: "delivery.title",
        description: "Heading above the delivery options",
        values: { et: "Tarneviis", en: "Delivery", ru: "Способ доставки" },
      },
      {
        key: "delivery.parcel_machine",
        values: {
          et: "Pakiautomaat",
          en: "Parcel machine",
          ru: "Посылочный автомат",
        },
      },
      {
        key: "delivery.courier",
        description: "Max 20 characters",
        values: { et: "Kuller", en: "Courier" },
      },
    ],
  });

  await applyChanges(db, {
    projectId,
    actor: { userId: mari, source: "web" },
    message: "Clearer pay button, customers asked what happens next",
    edits: [
      {
        type: "set",
        key: "checkout.pay_button",
        locale: "et",
        value: "Maksa ja kinnita tellimus",
      },
      {
        type: "set",
        key: "checkout.pay_button",
        locale: "en",
        value: "Pay and place order",
      },
    ],
  });

  await applyChanges(db, {
    projectId,
    actor: { userId: mari, source: "web" },
    message: "New tone for the spring redesign",
    edits: [
      {
        type: "set",
        key: "product.add_to_cart",
        locale: "et",
        value: "Viska korvi",
        draft: true,
        draftGroup: "Spring redesign",
      },
      {
        type: "set",
        key: "product.add_to_cart",
        locale: "en",
        value: "Pop it in the cart",
        draft: true,
        draftGroup: "Spring redesign",
      },
      {
        type: "set",
        key: "nav.cart",
        locale: "en",
        value: "Your bag",
        draft: true,
        draftGroup: "Spring redesign",
      },
    ],
  });

  const token = await createApiToken(db, {
    projectId,
    name: "Seed token",
    canWrite: true,
    userId: kaarel,
  });
  console.log(
    `Seeded demo-shop. Log in as mari@copydeck.test or dev@copydeck.test, password ${PASSWORD}`,
  );
  console.log(`TRANSLATE_TOKEN=${token.token}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
