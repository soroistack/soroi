// Soroi MCP puts "meet_" in front of the tool names. The MCP link of one call does not.
const task = (prefix: string) =>
  `Follow it with ${prefix}read_transcript: wait_seconds 25, then again with the \`next\` value, until \`live\` is false. While the whiteboard is on, keep it up to date with ${prefix}update_whiteboard after each new topic. When the call ends, give me a short summary: decisions, tasks with names, open questions.`;

export const followPrompt = (link: string) =>
  `Take notes in my Soroi Meet call ${link}. ${task("meet_")}`;

export const GUEST_PROMPT = `Take notes in my call with the meet-call tools. ${task("")}`;

export const guestCommand = (url: string) =>
  `claude mcp add --transport http meet-call ${url}`;

export const WATCH_PROMPT = `/loop 5m Check my Soroi Meet calls with meet_list_meetings. If people are in a call with a transcript now, take notes in it. ${task("meet_")} If a call with a transcript ended since your last check and you did not follow it, read it and give me the same summary.`;
