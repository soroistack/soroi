// Dev seed: a demo shop with history, a missing text and two branches, in the Acme workspace. Run: pnpm seed
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
import { eq, sql } from "drizzle-orm";
import { createApiToken } from "~/features/api-tokens/server/service";
import { applyBranchChanges } from "~/features/branches/server/apply-branch-changes";
import { createBranch, mergeBranch } from "~/features/branches/server/service";
import { project } from "~/features/projects/server/schema";
import { createProject } from "~/features/projects/server/service";
import { upsertTexts } from "~/features/sync/server/upsert-texts";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

async function userId(email: string) {
  const found = await auth.users.byEmail(email);
  if (!found)
    throw new Error(
      `${email} is missing. Run \`pnpm seed\` in apps/account first.`,
    );
  return found.id;
}

async function acmeWorkspaceId() {
  const [row] = (
    await db.execute<{ id: string }>(
      sql`select id from auth.workspaces where name = 'Acme'`,
    )
  ).rows;
  if (!row)
    throw new Error(
      "No Acme workspace. Run `pnpm seed` in apps/account first.",
    );
  return row.id;
}

async function main() {
  if (env.APP_ENV !== "development")
    throw new Error("The seed runs only with APP_ENV=development.");
  const mari = await userId("mari@soroi.test");
  const kaarel = await userId("dev@soroi.test");
  const workspaceId = await acmeWorkspaceId();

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
    workspaceId,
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

  // A feature branch with changed texts and a new key. Main then changes one of the same texts,
  // so the branch shows a conflict to settle before the merge.
  // An older branch, already merged, so the tree shows a closed lane.
  await createBranch(db, { projectId, name: "delivery-copy", userId: mari });
  await applyBranchChanges(db, {
    projectId,
    branch: "delivery-copy",
    actor: { userId: mari, source: "web" },
    message: "Shorter delivery titles, task TSC-120",
    edits: [
      {
        type: "set",
        key: "delivery.courier",
        locale: "en",
        value: "Courier to door",
      },
    ],
  });
  await mergeBranch(db, {
    projectId,
    source: "delivery-copy",
    target: null,
    actor: { userId: mari, source: "web" },
    message: "Delivery copy released, task TSC-120",
  });

  await createBranch(db, { projectId, name: "spring-redesign", userId: mari });
  await applyBranchChanges(db, {
    projectId,
    branch: "spring-redesign",
    actor: { userId: mari, source: "web" },
    message: "New tone for the spring redesign",
    edits: [
      {
        type: "set",
        key: "product.add_to_cart",
        locale: "et",
        value: "Viska korvi",
      },
      {
        type: "set",
        key: "product.add_to_cart",
        locale: "en",
        value: "Pop it in the cart",
      },
      { type: "set", key: "nav.cart", locale: "en", value: "Your bag" },
    ],
  });
  await applyBranchChanges(db, {
    projectId,
    branch: "spring-redesign",
    actor: { userId: kaarel, source: "mcp", tokenName: "Claude" },
    message: "Gift wrap option for the spring redesign, task TSC-140",
    edits: [
      {
        type: "createKey",
        key: "product.gift_wrap",
        description: "Checkbox under the add to cart button",
      },
      {
        type: "set",
        key: "product.gift_wrap",
        locale: "et",
        value: "Paki kingiks",
      },
      {
        type: "set",
        key: "product.gift_wrap",
        locale: "en",
        value: "Gift wrap it",
      },
      {
        type: "set",
        key: "product.gift_wrap",
        locale: "ru",
        value: "Упаковать в подарок",
      },
    ],
  });
  await applyChanges(db, {
    projectId,
    actor: { userId: kaarel, source: "web" },
    message: "Basket reads better than cart for UK customers",
    edits: [{ type: "set", key: "nav.cart", locale: "en", value: "Basket" }],
  });

  // A branch made from spring-redesign, merged back into it. It stays open.
  await createBranch(db, {
    projectId,
    name: "spring-redesign/banner",
    userId: mari,
    from: "spring-redesign",
  });
  await applyBranchChanges(db, {
    projectId,
    branch: "spring-redesign/banner",
    actor: { userId: mari, source: "web" },
    message: "Sold out banner for the redesign, task TSC-142",
    edits: [
      {
        type: "set",
        key: "product.out_of_stock",
        locale: "en",
        value: "Back soon",
      },
      {
        type: "set",
        key: "product.out_of_stock",
        locale: "et",
        value: "Varsti tagasi",
      },
    ],
  });
  await mergeBranch(db, {
    projectId,
    source: "spring-redesign/banner",
    target: "spring-redesign",
    actor: { userId: mari, source: "web" },
    message: "Banner texts into the redesign",
  });

  // A second branch that merges without conflicts.
  await createBranch(db, { projectId, name: "gift-cards", userId: kaarel });
  await applyBranchChanges(db, {
    projectId,
    branch: "gift-cards",
    actor: cli,
    message: "Gift card texts from the feature branch, task TSC-151",
    edits: [
      {
        type: "createKey",
        key: "checkout.gift_card",
        description: "Link under the pay button",
      },
      {
        type: "set",
        key: "checkout.gift_card",
        locale: "et",
        value: "Kasuta kinkekaarti",
      },
      {
        type: "set",
        key: "checkout.gift_card",
        locale: "en",
        value: "Use a gift card",
      },
      {
        type: "set",
        key: "checkout.gift_card",
        locale: "ru",
        value: "Использовать подарочную карту",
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
    "Seeded demo-shop in Acme. Log in as mari@soroi.test or dev@soroi.test, password soroi-demo-2026",
  );
  console.log(`TRANSLATE_TOKEN=${token.token}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
