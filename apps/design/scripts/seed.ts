// Dev seed: the Kalda Bakery project with tokens, components and screens in the Acme workspace. Run: pnpm seed
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
import type { Op } from "~/features/design/design";
import type { NodeInput } from "~/features/design/tree";
import { eq, sql } from "drizzle-orm";
import { applyOps } from "~/features/design/server/apply-ops";
import { inputToOps } from "~/features/design/tree";
import { project } from "~/features/projects/server/schema";
import { createProject } from "~/features/projects/server/service";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

// `pnpm seed other-slug` makes a separate copy, for trying things without touching the demo.
const SLUG = process.argv[2] ?? "kalda-bakery";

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

const column = (gap: number, padding: [number, number, number, number]) => ({
  mode: "column" as const,
  gap,
  padding,
  align: "stretch" as const,
  justify: "start" as const,
  wrap: false,
});

const row = (
  gap: number,
  padding: [number, number, number, number],
  justify: "start" | "between" = "between",
) => ({
  mode: "row" as const,
  gap,
  padding,
  align: "center" as const,
  justify,
  wrap: false,
});

function productRow(name: string, note: string, price: string): NodeInput {
  return {
    type: "frame",
    name: "Product row",
    width: 350,
    height: 72,
    fill: "$crumb",
    radius: 12,
    layout: row(12, [12, 16, 12, 16]),
    sizing: { w: "fill", h: "hug" },
    children: [
      {
        type: "frame",
        name: "Text",
        width: 220,
        height: 44,
        layout: column(2, [0, 0, 0, 0]),
        sizing: { w: "fill", h: "hug" },
        children: [
          {
            type: "text",
            name: "Name",
            content: name,
            textStyle: "title",
            color: "$ink",
          },
          {
            type: "text",
            name: "Note",
            content: note,
            textStyle: "small",
            color: "$muted",
          },
        ],
      },
      {
        type: "text",
        name: "Price",
        content: price,
        textStyle: "title",
        color: "$rye",
      },
    ],
  };
}

async function main() {
  if (env.APP_ENV !== "development")
    throw new Error("The seed runs only with APP_ENV=development.");
  const designerId = await userId("liis@soroi.test");
  const workspaceId = await acmeWorkspaceId();

  await db.delete(project).where(eq(project.slug, SLUG));
  const created = await createProject(
    db,
    {
      name: SLUG === "kalda-bakery" ? "Kalda Bakery" : `Kalda Bakery (${SLUG})`,
      slug: SLUG,
    },
    designerId,
    workspaceId,
  );
  if (!created.ok) throw new Error("Seed project failed");
  const { pageId } = created;
  const projectId = created.project.id;

  const tokens: Op[] = [
    {
      op: "setToken",
      token: { kind: "color", name: "paper", value: "#f6f1e9" },
    },
    {
      op: "setToken",
      token: { kind: "color", name: "crumb", value: "#fffaf3" },
    },
    { op: "setToken", token: { kind: "color", name: "ink", value: "#2b2420" } },
    {
      op: "setToken",
      token: { kind: "color", name: "muted", value: "#6f6259" },
    },
    { op: "setToken", token: { kind: "color", name: "rye", value: "#8a4b2a" } },
    {
      op: "setToken",
      token: { kind: "color", name: "on-rye", value: "#fdf6ee" },
    },
    {
      op: "setToken",
      token: {
        kind: "text",
        name: "display",
        value: {
          fontFamily: "Fraunces",
          fontSize: 32,
          fontWeight: 600,
          lineHeight: 1.15,
          letterSpacing: -0.01,
        },
      },
    },
    {
      op: "setToken",
      token: {
        kind: "text",
        name: "title",
        value: {
          fontFamily: "Fraunces",
          fontSize: 18,
          fontWeight: 600,
          lineHeight: 1.3,
          letterSpacing: 0,
        },
      },
    },
    {
      op: "setToken",
      token: {
        kind: "text",
        name: "body",
        value: {
          fontFamily: "IBM Plex Sans",
          fontSize: 16,
          fontWeight: 400,
          lineHeight: 1.5,
          letterSpacing: 0,
        },
      },
    },
    {
      op: "setToken",
      token: {
        kind: "text",
        name: "small",
        value: {
          fontFamily: "IBM Plex Sans",
          fontSize: 13,
          fontWeight: 500,
          lineHeight: 1.45,
          letterSpacing: 0,
        },
      },
    },
  ];
  await applyOps(db, projectId, tokens, {
    source: "seed",
    actor: "Seed",
    message: "Bakery palette and type",
  });

  const button = inputToOps(
    [
      {
        type: "frame",
        name: "Primary button",
        x: 0,
        y: -160,
        width: 350,
        height: 52,
        fill: "$rye",
        radius: 10,
        isComponent: true,
        description:
          "The one main action on a screen, like paying or ordering.",
        layout: {
          mode: "row",
          gap: 8,
          padding: [14, 20, 14, 20],
          align: "center",
          justify: "center",
          wrap: false,
        },
        children: [
          {
            type: "text",
            name: "Label",
            content: "Order for pickup",
            textStyle: "body",
            fontWeight: 600,
            color: "$on-rye",
          },
        ],
      },
    ],
    { pageId, parentId: null, startPosition: 0 },
  );
  const buttonId = button.ids[0]!;

  const screens = inputToOps(
    [
      {
        type: "frame",
        name: "Shop",
        x: 0,
        y: 0,
        width: 390,
        height: 844,
        fill: "$paper",
        layout: column(16, [56, 20, 32, 20]),
        children: [
          {
            type: "frame",
            name: "Header",
            width: 350,
            height: 80,
            layout: column(4, [0, 0, 8, 0]),
            sizing: { w: "fill", h: "hug" },
            children: [
              {
                type: "text",
                name: "Eyebrow",
                content: "Kalda, Telliskivi 60a",
                textStyle: "small",
                color: "$muted",
              },
              {
                type: "text",
                name: "Title",
                content: "Baked this morning",
                textStyle: "display",
                color: "$ink",
              },
            ],
          },
          productRow(
            "Rye loaf",
            "Sourdough, 900 g, sliced on request",
            "6.40 €",
          ),
          productRow("Cardamom bun", "Butter, cardamom, pearl sugar", "3.20 €"),
          productRow("Seeded kringel", "Pumpkin, sunflower, flax", "9.80 €"),
          {
            type: "text",
            name: "Pickup note",
            content:
              "Pickup from 8:00. Orders after 14:00 are ready the next morning.",
            textStyle: "body",
            color: "#7a6c62",
            sizing: { w: "fill", h: "hug" },
          },
          {
            type: "instance",
            name: "Primary button",
            componentId: buttonId,
            width: 350,
            height: 52,
            sizing: { w: "fill", h: "fixed" },
          },
        ],
      },
      {
        type: "frame",
        name: "Checkout",
        x: 470,
        y: 0,
        width: 390,
        height: 844,
        fill: "$paper",
        layout: column(20, [56, 20, 32, 20]),
        children: [
          {
            type: "text",
            name: "Title",
            content: "Your order",
            textStyle: "display",
            color: "$ink",
          },
          {
            type: "frame",
            name: "Summary",
            width: 350,
            height: 120,
            fill: "$crumb",
            radius: 12,
            layout: column(8, [16, 16, 16, 16]),
            sizing: { w: "fill", h: "hug" },
            children: [
              {
                type: "frame",
                name: "Line",
                width: 318,
                height: 24,
                layout: row(8, [0, 0, 0, 0]),
                sizing: { w: "fill", h: "hug" },
                children: [
                  {
                    type: "text",
                    name: "Item",
                    content: "2 × Rye loaf",
                    textStyle: "body",
                    color: "$ink",
                  },
                  {
                    type: "text",
                    name: "Amount",
                    content: "12.80 €",
                    textStyle: "body",
                    color: "$ink",
                  },
                ],
              },
              {
                type: "frame",
                name: "Line",
                width: 318,
                height: 24,
                layout: row(8, [0, 0, 0, 0]),
                sizing: { w: "fill", h: "hug" },
                children: [
                  {
                    type: "text",
                    name: "Item",
                    content: "1 × Cardamom bun",
                    textStyle: "body",
                    color: "$ink",
                  },
                  {
                    type: "text",
                    name: "Amount",
                    content: "3.20 €",
                    textStyle: "body",
                    color: "$ink",
                  },
                ],
              },
              {
                type: "frame",
                name: "Total",
                width: 318,
                height: 28,
                layout: row(8, [8, 0, 0, 0]),
                sizing: { w: "fill", h: "hug" },
                children: [
                  {
                    type: "text",
                    name: "Label",
                    content: "Total",
                    textStyle: "title",
                    color: "$ink",
                  },
                  {
                    type: "text",
                    name: "Sum",
                    content: "16.00 €",
                    textStyle: "title",
                    color: "$rye",
                  },
                ],
              },
            ],
          },
          {
            type: "instance",
            name: "Pay button",
            componentId: buttonId,
            width: 350,
            height: 52,
            sizing: { w: "fill", h: "fixed" },
            overrides: {},
          },
        ],
      },
    ],
    { pageId, parentId: null, startPosition: 1 },
  );

  // The Checkout button gets its own label through an override of the component's text layer.
  const labelId = (
    button.ops.find(
      (op) => op.op === "create" && op.node.name === "Label",
    ) as Extract<Op, { op: "create" }>
  ).node.id;
  for (const op of screens.ops) {
    if (op.op === "create" && op.node.name === "Pay button")
      op.node.props.overrides = { [labelId]: { content: "Pay 16.00 €" } };
  }

  await applyOps(db, projectId, [...button.ops, ...screens.ops], {
    source: "seed",
    actor: "Seed",
    message: "Shop and checkout screens",
  });
  console.log(
    `Seeded http://design.soroi.localhost:3095/p/${SLUG} in Acme. Sign in as liis@soroi.test / soroi-demo-2026`,
  );
}

try {
  await main();
} finally {
  await pool.end();
}
