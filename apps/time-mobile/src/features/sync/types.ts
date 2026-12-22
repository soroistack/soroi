// The shapes of the Time server's phone API (`apps/time` src/features/mobile/server). Change both together.

export type Entry = {
  id: string;
  description: string;
  projectId: string | null;
  startedAt: string;
  endedAt: string | null;
  locked: boolean;
  // updatedAt on the server. Null for an entry the phone made and has not synced yet.
  updatedAt: string | null;
  // The phone changed it and the server has not confirmed it yet.
  pending?: boolean;
};

export type Project = {
  id: string;
  name: string;
  color: string;
  client: string | null;
  archived: boolean;
};

export type Recent = { description: string; projectId: string | null };

export type QuestionSummary = {
  id: string;
  askedBy: string;
  personId: string;
  entryId: string | null;
  startDate: string | null;
  endDate: string | null;
  status: "open" | "resolved";
  unread: boolean;
  firstMessage: string;
  messages: number;
  activityAt: string;
  entryStartedAt: string | null;
};

export type Person = { id: string; name: string };

export type PhoneState = {
  user: { id: string; email: string; name: string };
  isAdmin: boolean;
  timeZone: string;
  today: string;
  range: { from: string; to: string };
  entries: Entry[];
  projects: Project[];
  recent: Recent[];
  questions: QuestionSummary[];
  people: Person[];
};

export type Op =
  | {
      op: string;
      kind: "start";
      id: string;
      at: string;
      description: string;
      projectId: string | null;
    }
  | { op: string; kind: "stop"; id: string; at: string }
  | {
      op: string;
      kind: "create";
      id: string;
      description: string;
      projectId: string | null;
      startedAt: string;
      endedAt: string;
    }
  | {
      op: string;
      kind: "update";
      id: string;
      base: string | null;
      description?: string;
      projectId?: string | null;
      startedAt?: string;
      endedAt?: string | null;
    }
  | { op: string; kind: "delete"; id: string; base: string | null }
  | {
      op: string;
      kind: "reply";
      id: string;
      questionId: string;
      body: string;
      // When the person sent it. Only the phone reads it.
      at: string;
    };

export type OpResult =
  // `note` tells the person what the server changed to save it.
  | { op: string; ok: true; note?: string }
  | { op: string; ok: false; error: string };

export type SyncAnswer = { results: OpResult[]; state: PhoneState };

type Snapshot = {
  projectId: string | null;
  description: string;
  startedAt: string;
  endedAt: string | null;
};

export type Thread = {
  question: {
    id: string;
    askedBy: string;
    personId: string;
    entryId: string | null;
    startDate: string | null;
    endDate: string | null;
    status: "open" | "resolved";
    createdAt: string;
  };
  messages: {
    id: string;
    authorId: string;
    body: string;
    createdAt: string;
    pending?: boolean;
  }[];
  entries: {
    id: string;
    description: string;
    projectId: string | null;
    startedAt: string;
    endedAt: string | null;
  }[];
  changes: {
    id: string;
    entryId: string;
    actorId: string;
    kind: "created" | "updated" | "deleted";
    before: Snapshot | null;
    after: Snapshot | null;
    at: string;
  }[];
};
