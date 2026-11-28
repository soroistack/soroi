export const SHARE_HOURS = [1, 24, 168] as const;

export const SHARE_HOUR_LABELS: Record<(typeof SHARE_HOURS)[number], string> = {
  1: "1 hour",
  24: "1 day",
  168: "7 days",
};

export type SharedSecret = {
  kind: "login" | "api_key" | "env" | "note";
  name: string;
  url: string | null;
  username: string | null;
  fields: Record<string, string>;
};
