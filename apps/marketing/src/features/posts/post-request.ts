// Work the team asks of its AI. The app never calls a model: the team's agent reads open
// requests over MCP and answers with add_designs or add_copies.
export type RequestKind = "designs" | "variants" | "copies";

export interface PostRequest {
  kind: RequestKind;
  instruction: string;
  // The design to make variants of. Only for "variants".
  designId: string | null;
}

// What to tell the agent. One prompt works for every request.
export const AGENT_PROMPT = "Do the open requests in Soroi Marketing.";
