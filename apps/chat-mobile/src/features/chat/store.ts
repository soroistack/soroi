import type { ChatState, Message, Room } from "~/features/chat/types";
import { useSyncExternalStore } from "react";
import { mergeMessages, trimRoom } from "~/features/chat/merge";
import {
  readJson,
  removeJson,
  wipeAll,
  writeJson,
} from "~/features/store/disk";

// The phone's copy of the chat. Screens read only this, so they work the same without a connection.
// One JSON file per channel plus an index; the newest messages of each channel stay on disk.

const KEEP_MESSAGES = 400;
const SAVE_MS = 300;

const empty: ChatState = {
  cursor: null,
  channels: {},
  reads: {},
  pendingReads: {},
  members: [],
  emojis: [],
  rooms: {},
  outbox: [],
};

type Index = Omit<ChatState, "rooms">;

let state = empty;
const listeners = new Set<() => void>();
const unsaved = new Set<string>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function chat() {
  return state;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Pick a value that keeps its identity until it changes, never a new object. */
export function useChat<T>(pick: (state: ChatState) => T) {
  return useSyncExternalStore(subscribe, () => pick(state));
}

/** Changes the copy. `touched` are the rooms to write to disk. */
export function changeChat(next: Partial<ChatState>, touched: string[] = []) {
  state = { ...state, ...next };
  for (const id of touched) unsaved.add(id);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushChat, SAVE_MS);
  for (const listener of listeners) listener();
}

export function changeRoom(channelId: string, room: Room) {
  changeChat({ rooms: { ...state.rooms, [channelId]: room } }, [channelId]);
}

export function putMessages(channelId: string, messages: Message[]) {
  const room = state.rooms[channelId] ?? { from: null, messages: [] };
  changeRoom(channelId, {
    ...room,
    messages: mergeMessages(room.messages, messages),
  });
}

export function findMessage(id: string) {
  for (const room of Object.values(state.rooms)) {
    const found = room.messages.find((message) => message.id === id);
    if (found) return found;
  }
  return undefined;
}

/** Writes to disk now: when a message is queued and when the app goes to the back. */
export function flushChat() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  for (const id of unsaved) {
    const room = state.rooms[id];
    // A channel the person only looks into is not kept: sync does not bring its changes.
    if (room && id in state.reads)
      writeJson(`room-${id}`, trimRoom(room, KEEP_MESSAGES));
    else removeJson(`room-${id}`);
  }
  unsaved.clear();
  const { rooms: _rooms, ...index } = state;
  writeJson("index", index satisfies Index);
}

export function loadChat() {
  const index = readJson<Index>("index");
  if (!index) return;
  const rooms: Record<string, Room> = {};
  for (const id of Object.keys(index.reads)) {
    const room = readJson<Room>(`room-${id}`);
    if (room) rooms[id] = room;
  }
  state = { ...empty, ...index, rooms };
  for (const listener of listeners) listener();
}

/** Signing out deletes the phone's copy, unsent messages included. */
export function wipeChat() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  unsaved.clear();
  wipeAll();
  state = empty;
  for (const listener of listeners) listener();
}
