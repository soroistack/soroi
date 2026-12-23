import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { authUser } from "~/features/find/server/auth-tables";
import { liveLocation } from "~/features/find/server/schema";
import {
  acceptInvite,
  createInvite,
  forgetDevice,
  inviteInfo,
  look,
  peopleFor,
  registerDevice,
  saveFixes,
  setPaused,
  sharesOf,
  stopShare,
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

async function storedLng(userId: string) {
  const [row] = await db
    .select({ lng: liveLocation.lng })
    .from(liveLocation)
    .where(eq(liveLocation.userId, userId));
  return row?.lng ?? null;
}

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
    ).toEqual({ paused: true, kept: false });
    expect((await peopleFor(jaan))[0]).toMatchObject({
      paused: true,
      position: null,
    });
    await setPaused(mari, false);
    expect((await peopleFor(jaan))[0]!.paused).toBe(false);
  });

  it("keeps a pause that comes while a fix is on its way", async () => {
    const { mari, jaan } = await friends();
    const now = Date.now();
    for (let i = 0; i < 20; i++) {
      await setPaused(mari, false);
      await Promise.all([
        saveFixes(mari, {
          fixes: [fix(24.7, 59.4, now + i)],
          source: "move",
        }),
        setPaused(mari, true),
      ]);
      expect(await storedLng(mari)).toBeNull();
    }
    expect((await peopleFor(jaan))[0]!.position).toBeNull();
  });

  it("stores nothing while nobody may see it, and drops it with the last viewer", async () => {
    const { mari, jaan } = await friends();
    const at = () => ({
      fixes: [fix(24.7, 59.4, Date.now())],
      source: "move" as const,
    });
    expect(await saveFixes(mari, at())).toEqual({ paused: false, kept: true });
    expect((await sharesOf(mari)).live).toBe(true);
    await stopShare(mari, jaan);
    expect(await storedLng(mari)).toBeNull();
    expect((await sharesOf(mari)).live).toBe(false);
    expect(await saveFixes(mari, at())).toEqual({ paused: false, kept: false });
    expect(await storedLng(mari)).toBeNull();
  });

  it("forgets the location on sign-out and refuses a late fix", async () => {
    const { mari, jaan } = await friends();
    const at = {
      fixes: [fix(24.7, 59.4, Date.now())],
      source: "move" as const,
    };
    await saveFixes(mari, at);
    await forgetDevice(mari);
    expect(await saveFixes(mari, at)).toEqual({ paused: true, kept: false });
    expect(await storedLng(mari)).toBeNull();
    expect((await peopleFor(jaan))[0]!.position).toBeNull();
  });

  it("forgets a location the phone has not confirmed for a week", async () => {
    const { mari, jaan } = await friends();
    const old = new Date(Date.now() - 8 * 86_400_000);
    await saveFixes(
      mari,
      { fixes: [fix(24.7, 59.4, old.getTime())], source: "move" },
      old,
    );
    expect((await look(jaan))[0]!.position).toBeNull();
    expect(await storedLng(mari)).toBeNull();
  });

  it("takes fixes from a phone whose clock is ahead", async () => {
    const { mari, jaan } = await friends();
    const now = Date.now();
    await saveFixes(mari, {
      fixes: [fix(24.7, 59.4, now + 5 * 60_000)],
      source: "move",
    });
    const [seen] = await peopleFor(jaan);
    expect(seen!.position).toEqual([24.7, 59.4]);
    expect(seen!.fixedAt).toBeLessThanOrEqual(Date.now());
  });

  it("stops at once when the owner stops sharing", async () => {
    const { mari, jaan } = await friends();
    // A second link she made earlier must not let him back in.
    const spare = await createInvite(mari);
    await stopShare(mari, jaan);
    expect(await peopleFor(jaan)).toEqual([]);
    expect(await acceptInvite(jaan, spare!.code, false)).toEqual({
      ok: false,
      error: "invalid",
    });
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
