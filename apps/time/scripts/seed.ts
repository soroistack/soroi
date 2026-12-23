import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { addDays, localDate, mondayOf, zonedTime } from "~/features/clock/zone";
import {
  createEntry,
  startTimer,
  updateEntry,
} from "~/features/entries/server/service";
import { createLock } from "~/features/locks/server/service";
import {
  createClient,
  createProject,
  updateProject,
} from "~/features/projects/server/service";
import {
  askQuestion,
  replyToQuestion,
  setQuestionStatus,
} from "~/features/questions/server/service";
import { db, pool } from "~/platform/db";

// Demo hours in Acme: six weeks for Mari (owner), Jaan and Liis (members), some entries that look wrong,
// questions and an invoiced October. The people come from the account seed: run `pnpm seed` in apps/account first.
// A second run replaces Acme's time data.
const WORKSPACE = "Acme";
const zone = "Europe/Tallinn";

const [workspace] = (
  await db.execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
).rows;
if (!workspace) {
  throw new Error("No Acme workspace. Run `pnpm seed` in apps/account first.");
}
const people = Object.fromEntries(
  (
    await db.execute<{ id: string; email: string; role: string }>(
      sql`select u.id, u.email, m.role from auth.users u join auth.members m on m.user_id = u.id where m.workspace_id = ${workspace.id}`,
    )
  ).rows.map((row) => [row.email.split("@")[0]!, row]),
);
const actor = (name: string): Actor => {
  const row = people[name];
  if (!row) throw new Error(`No ${name}@soroi.test in Acme.`);
  return {
    userId: row.id,
    workspaceId: workspace.id,
    isAdmin: row.role === "owner" || row.role === "admin",
    timeZone: zone,
  };
};
const mari = actor("mari");
const jaan = actor("jaan");
const liis = actor("liis");

for (const table of ["question", "lock", "entry", "entry_change"]) {
  await db.execute(
    sql`delete from ${sql.identifier("time")}.${sql.identifier(table)} where workspace_id = ${workspace.id}`,
  );
}
await db.execute(
  sql`delete from time.project where workspace_id = ${workspace.id}`,
);
await db.execute(
  sql`delete from time.client where workspace_id = ${workspace.id}`,
);

const ratas = (await createClient(db, mari, { name: "Ratas Bikes" })).id;
const nordic = (await createClient(db, mari, { name: "Nordic Foods OÜ" })).id;
const project = async (name: string, clientId: string | null, color: string) =>
  (await createProject(db, mari, { name, clientId, color })).id;
const booking = await project("Booking page", ratas, "teal");
const campaign = await project("Spring campaign", ratas, "pink");
const warehouse = await project("Warehouse app", nordic, "blue");
const support = await project("Support", nordic, "orange");
const meetings = await project("Team meetings", null, "slate");
const hiring = await project("Hiring", null, "violet");
const oldSite = await project("Old website", ratas, "yellow");
await updateProject(db, mari, oldSite, { archived: true });

// A fixed pseudo-random sequence, so every run gives the same hours.
let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]!;

const work: Record<string, { projectId: string; texts: string[] }[]> = {
  mari: [
    {
      projectId: booking,
      texts: ["Booking flow review", "Call with Ratas", "Price list"],
    },
    { projectId: warehouse, texts: ["Sprint planning", "Pick list spec"] },
    { projectId: meetings, texts: ["Weekly sync", "One to ones"] },
    { projectId: hiring, texts: ["Interviews", "Job post"] },
  ],
  jaan: [
    {
      projectId: booking,
      texts: ["Calendar widget", "Payment step", "Booking emails"],
    },
    {
      projectId: warehouse,
      texts: ["Barcode scanner", "Stock sync", "Offline mode"],
    },
    { projectId: support, texts: ["Login issue", "Export bug"] },
  ],
  liis: [
    { projectId: campaign, texts: ["Ad sizes", "Landing page copy", "Photos"] },
    { projectId: booking, texts: ["Booking page design", "Icons"] },
    { projectId: support, texts: ["Customer emails"] },
  ],
};

const today = localDate(new Date(), zone);
const thisMonday = mondayOf(today);
const firstMonday = addDays(thisMonday, -7 * 6);
const at = (date: string, minutes: number) => {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return zonedTime(date, `${h}:${m}`, zone);
};

let count = 0;
for (const name of ["mari", "jaan", "liis"] as const) {
  const person = actor(name);
  for (let day = firstMonday; day < today; day = addDays(day, 1)) {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    if (random() < 0.08) continue;
    let minute = 8 * 60 + 30 + Math.floor(random() * 4) * 15;
    const blocks = 2 + Math.floor(random() * 3);
    for (let block = 0; block < blocks; block++) {
      const length = (4 + Math.floor(random() * 9)) * 15;
      const job = pick(work[name]!);
      await createEntry(db, person, {
        projectId: job.projectId,
        description: pick(job.texts),
        startedAt: at(day, minute),
        endedAt: at(day, minute + length),
      });
      count++;
      minute += length + (block === 0 ? 45 : 15);
    }
  }
}

// Entries the clean-up list finds.
const lastWeek = addDays(thisMonday, -7);
const overlap = await createEntry(db, jaan, {
  projectId: warehouse,
  description: "Stock sync review",
  startedAt: at(addDays(lastWeek, 1), 9 * 60 + 30),
  endedAt: at(addDays(lastWeek, 1), 11 * 60 + 15),
});
await createEntry(db, jaan, {
  description: "Fixing the printer",
  startedAt: at(addDays(lastWeek, 2), 16 * 60 + 30),
  endedAt: at(addDays(lastWeek, 2), 17 * 60 + 15),
});
const night = await createEntry(db, liis, {
  projectId: campaign,
  description: "Ad sizes",
  startedAt: at(addDays(lastWeek, 3), 17 * 60),
  endedAt: at(addDays(lastWeek, 4), 8 * 60 + 40),
});
await createEntry(db, mari, {
  projectId: meetings,
  description: "Weekly sync",
  startedAt: at(addDays(lastWeek, 4), 15 * 60),
  endedAt: at(addDays(lastWeek, 4), 15 * 60),
});

// An invoiced October for Ratas Bikes.
await createLock(db, mari, {
  clientId: ratas,
  from: "2026-10-01",
  to: "2026-10-31",
  note: "Invoice 2026-114",
});

// Mari asked Liis about the night entry. Liis fixed it and answered. It waits for Mari.
const nightQuestion = await askQuestion(db, mari, {
  entryId: night.id,
  body: "Did the ad sizes really take all night? 15 hours on one entry.",
});
await updateEntry(db, liis, night.id, {
  endedAt: at(addDays(lastWeek, 3), 19 * 60 + 10),
});
await replyToQuestion(
  db,
  liis,
  nightQuestion.id,
  "No, I forgot the timer. I stopped at 19:10, fixed it now.",
);

// Mari asks Jaan about the overlap. It is new for Jaan.
await askQuestion(db, mari, {
  entryId: overlap.id,
  body: "This overlaps your Barcode scanner work on the same morning. Which one is right?",
});

// An older question that is done.
const older = await askQuestion(db, mari, {
  personId: jaan.userId,
  from: addDays(thisMonday, -21),
  to: addDays(thisMonday, -15),
  body: "Friday is empty this week. Did you work?",
});
await replyToQuestion(db, jaan, older.id, "I was sick on Friday.");
await setQuestionStatus(db, mari, older.id, "resolved");

// Jaan's timer runs.
await startTimer(db, jaan, {
  projectId: warehouse,
  description: "Offline mode",
});

await pool.end();
console.info(`Seeded ${count + 4} entries in ${WORKSPACE}.`);
