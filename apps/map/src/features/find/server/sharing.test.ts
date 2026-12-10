import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { authUser } from "~/features/find/server/auth-tables";
import { liveLocation } from "~/features/find/server/schema";
import {
  acceptInvite,
  createInvite,
  inviteInfo,
  look,
  peopleFor,
  registerDevice,
  removeShare,
  saveFixes,
  setPaused,
  sharesOf,
} from "~/features/find/server/sharing";
import { db } from "~/platform/db";

async function person(name: string) {
  const id = randomUUID();
  await db
    .insert(authUser)
    .values({ id, name, email: `${name}-${id}@soroi.test` });
  return id;
}

async function friends() {
  const mari = await person("Mari");
  const jaan = await person("Jaan");
  const invite = await createInvite(mari);
  const result = await acceptInvite(jaan, invite!.code, false);
  expect(result.ok).toBe(true);
  return { mari, jaan };
}

const fix = (lng: number, lat: number, time: number, accuracy = 20) => ({
  lng,
  lat,
  accuracy,
  time,
});

describe("invites", () => {
  it("shares one way and works once", async () => {
    const mari = await person("Mari");
    const jaan = await person("Jaan");
    const kati = await person("Kati");
    const invite = await createInvite(mari);
    expect(await inviteInfo(invite!.code)).toMatchObject({ name: "Mari" });

    expect(await acceptInvite(jaan, invite!.code, false)).toMatchObject({
      ok: true,
    });
    expect(await acceptInvite(kati, invite!.code, false)).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await inviteInfo(invite!.code)).toBeNull();

    const shares = await sharesOf(jaan);
    expect(shares.seeing.map((c) => c.name)).toEqual(["Mari"]);
    expect(shares.sharingWith).toEqual([]);
  });

  it("shares back when asked and refuses the own link", async () => {
    const mari = await person("Mari");
    const jaan = await person("Jaan");
    const own = await createInvite(mari);
    expect(await acceptInvite(mari, own!.code, false)).toEqual({
      ok: false,
      error: "own",
    });
    await acceptInvite(jaan, own!.code, true);
    expect((await sharesOf(mari)).seeing.map((c) => c.id)).toEqual([jaan]);
  });

  it("refuses an expired link", async () => {
    const mari = await person("Mari");
    const old = new Date(Date.now() - 8 * 86_400_000);
    const invite = await createInvite(mari, old);
    expect(await inviteInfo(invite!.code)).toBeNull();
  });
});

describe("locations", () => {
  it("shows the newest fix only to viewers", async () => {
    const { mari, jaan } = await friends();
    const stranger = await person("Võõras");
    const now = Date.now();
    await saveFixes(mari, {
      fixes: [fix(24.7, 59.4, now - 60_000), fix(24.75, 59.43, now - 5000)],
      source: "move",
      battery: 80,
    });
    // A late batch with an older fix does not move her back.
    await saveFixes(mari, {
      fixes: [fix(24.6, 59.3, now - 120_000)],
      source: "move",
    });
    const [seen] = await peopleFor(jaan);
    expect(seen).toMatchObject({
      name: "Mari",
      position: [24.75, 59.43],
      battery: 80,
    });
    expect(await peopleFor(stranger)).toEqual([]);
  });

  it("keeps `since` while the person stays on the same spot", async () => {
    const { mari, jaan } = await friends();
    const t = Date.now() - 600_000;
    await saveFixes(mari, { fixes: [fix(24.7, 59.4, t)], source: "move" });
    await saveFixes(mari, {
      fixes: [fix(24.7003, 59.4002, t + 300_000)],
      source: "ping",
    });
    expect((await peopleFor(jaan))[0]!.since).toBe(t);
    await saveFixes(mari, {
      fixes: [fix(24.72, 59.41, t + 400_000)],
      source: "move",
    });
    expect((await peopleFor(jaan))[0]!.since).toBe(t + 400_000);
  });

  it("drops the location on pause and takes none while paused", async () => {
    const { mari, jaan } = await friends();
    await saveFixes(mari, {
      fixes: [fix(24.7, 59.4, Date.now())],
      source: "move",
    });
    await setPaused(mari, true);
    expect(
      await saveFixes(mari, {
        fixes: [fix(24.7, 59.4, Date.now())],
        source: "move",
      }),
    ).toEqual({ paused: true });
    expect((await peopleFor(jaan))[0]).toMatchObject({
      paused: true,
      position: null,
    });
    await setPaused(mari, false);
    expect((await peopleFor(jaan))[0]!.paused).toBe(false);
  });

  it("stops at once when the owner stops sharing", async () => {
    const { mari, jaan } = await friends();
    await removeShare(mari, jaan);
    expect(await peopleFor(jaan)).toEqual([]);
  });
});

describe("pings", () => {
  it("asks a stale phone once per gap, and never a fresh one", async () => {
    const { mari, jaan } = await friends();
    await registerDevice(mari, {
      pushToken: "ExponentPushToken[test]",
      platform: "ios",
    });
    const now = new Date();
    await saveFixes(
      mari,
      { fixes: [fix(24.7, 59.4, now.getTime() - 600_000)], source: "move" },
      new Date(now.getTime() - 600_000),
    );

    const first = await look(jaan, now);
    expect(first[0]!.asking).toBe(true);
    const pinged = async () =>
      (
        await db
          .select({ at: liveLocation.pingedAt })
          .from(liveLocation)
          .where(eq(liveLocation.userId, mari))
      )[0]!.at!.getTime();
    expect(await pinged()).toBe(now.getTime());

    await look(jaan, new Date(now.getTime() + 30_000));
    expect(await pinged()).toBe(now.getTime());

    await saveFixes(
      mari,
      { fixes: [fix(24.7, 59.4, now.getTime() + 130_000)], source: "ping" },
      new Date(now.getTime() + 130_000),
    );
    // The gap has passed, but the fix is fresh.
    await look(jaan, new Date(now.getTime() + 150_000));
    expect(await pinged()).toBe(now.getTime());
  });

  it("does not ask a paused phone", async () => {
    const { mari, jaan } = await friends();
    await registerDevice(mari, {
      pushToken: "ExponentPushToken[paused]",
      platform: "android",
    });
    await setPaused(mari, true);
    expect((await look(jaan))[0]!.asking).toBe(false);
  });
});
