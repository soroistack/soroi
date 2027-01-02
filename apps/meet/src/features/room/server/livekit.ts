import { createHmac } from "node:crypto";
import { guestOf } from "~/features/room/participant";
import { env } from "~/platform/env";

export type ParticipantInfo = { guest: boolean };

export type PersonInCall = { userId: string | null; name: string };

// LiveKit's grants, as in its access tokens. Only the ones Meet uses.
type VideoGrant = {
  room?: string;
  roomJoin?: boolean;
  roomList?: boolean;
  roomAdmin?: boolean;
  canPublish?: boolean;
  canSubscribe?: boolean;
  canPublishData?: boolean;
  canUpdateOwnMetadata?: boolean;
};

const base64url = (value: string | Buffer) =>
  Buffer.from(value).toString("base64url");

// A LiveKit access token: a JWT signed with HS256 by the API secret. Written here instead of
// livekit-server-sdk, whose protobuf code took the build over the 2 GB of Deploy's builder.
export function signLiveKitToken(
  keys: { apiKey: string; apiSecret: string },
  claims: {
    identity?: string;
    name?: string;
    metadata?: string;
    ttlSeconds: number;
    video: VideoGrant;
  },
  now = Date.now(),
) {
  const issuedAt = Math.floor(now / 1000);
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      iss: keys.apiKey,
      sub: claims.identity,
      name: claims.name,
      metadata: claims.metadata,
      nbf: issuedAt,
      exp: issuedAt + claims.ttlSeconds,
      video: claims.video,
    }),
  );
  const signature = createHmac("sha256", keys.apiSecret)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

const keys = () => ({
  apiKey: env.LIVEKIT_API_KEY,
  apiSecret: env.LIVEKIT_API_SECRET,
});

// One LiveKit room per meeting, named by the meeting id. LiveKit makes the room on the first join
// and closes it when the last person leaves.
export function joinToken(input: {
  meetingId: string;
  identity: string;
  name: string;
  guest: boolean;
}) {
  return signLiveKitToken(keys(), {
    identity: input.identity,
    name: input.name,
    metadata: JSON.stringify({ guest: input.guest } satisfies ParticipantInfo),
    // Only for joining. A call goes on after the token expires.
    ttlSeconds: 600,
    video: {
      room: input.meetingId,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      canUpdateOwnMetadata: false,
    },
  });
}

function apiUrl() {
  return env.LIVEKIT_API_URL ?? env.LIVEKIT_URL.replace(/^ws/, "http");
}

type ListedRoom = {
  name?: string;
  numParticipants?: number;
  num_participants?: number;
};

// LiveKit's RoomService: Twirp with JSON.
async function roomService(method: string, video: VideoGrant, body: unknown) {
  const token = signLiveKitToken(keys(), { ttlSeconds: 60, video });
  const response = await fetch(
    `${apiUrl()}/twirp/livekit.RoomService/${method}`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(2000),
    },
  );
  // LiveKit's answer for the people in an empty room.
  if (response.status === 404 && method === "ListParticipants") return {};
  if (!response.ok) throw new Error(`LiveKit answered ${response.status}`);
  return response.json() as Promise<unknown>;
}

async function countPeople(meetingIds: string[]) {
  const body = (await roomService(
    "ListRooms",
    { roomList: true },
    { names: meetingIds },
  )) as { rooms?: ListedRoom[] };
  return new Map(
    (body.rooms ?? []).map((room) => [
      room.name ?? "",
      room.numParticipants ?? room.num_participants ?? 0,
    ]),
  );
}

// How many people are in each meeting now, from LiveKit.
// The list still shows when LiveKit is down.
export async function peopleInRooms(meetingIds: string[]) {
  if (meetingIds.length === 0) return new Map<string, number>();
  try {
    return await countPeople(meetingIds);
  } catch (error) {
    console.warn("Could not read the LiveKit rooms", error);
    return new Map<string, number>();
  }
}

// Null when LiveKit does not answer: then nobody knows if the room is empty.
export async function peopleInRoom(meetingId: string) {
  try {
    return (await countPeople([meetingId])).get(meetingId) ?? 0;
  } catch (error) {
    console.warn("Could not read the LiveKit room", error);
    return null;
  }
}

type ListedParticipant = {
  identity?: string;
  name?: string;
  metadata?: string;
};

async function listParticipants(room: string) {
  const { participants = [] } = (await roomService(
    "ListParticipants",
    { roomAdmin: true, room },
    { room },
  )) as { participants?: ListedParticipant[] };
  return participants;
}

/** Who is in one room now, each person once. Throws when LiveKit does not answer. */
export async function participantsInRoom(
  room: string,
): Promise<PersonInCall[]> {
  const people = new Map<string, PersonInCall>();
  for (const item of await listParticipants(room)) {
    if (!item.identity) continue;
    // The identity is "<user id>-<random>", see room/server/router.ts.
    const userId = guestOf(item.metadata)
      ? null
      : item.identity.slice(0, item.identity.lastIndexOf("-"));
    people.set(userId ?? item.identity, { userId, name: item.name ?? "" });
  }
  return [...people.values()];
}

// Null when LiveKit does not answer.
export async function isInRoom(meetingId: string, identity: string) {
  try {
    const participants = await listParticipants(meetingId);
    return participants.some((person) => person.identity === identity);
  } catch (error) {
    console.warn("Could not read the people in the LiveKit room", error);
    return null;
  }
}
