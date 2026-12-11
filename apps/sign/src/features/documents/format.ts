import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

// Shared by the owner's pages and the signer's page.

type Outputs = inferRouterOutputs<AppRouter>;
export type DocumentListItem = Outputs["documents"]["list"][number];
export type DocumentDetail = Outputs["documents"]["get"];
export type SigningView = Outputs["signing"]["view"];
export type Signer = SigningView["signers"][number];

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const dateOnly = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export const formatDateTime = (date: Date) => dateTime.format(date);
export const formatDate = (date: Date) => dateOnly.format(date);

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function methodText(signer: Pick<Signer, "method" | "identityCode">) {
  if (signer.method === "smart-id")
    return `Smart-ID, ${signer.identityCode ?? ""}`;
  return "E-mail code";
}

export function statusText(signed: number, total: number, completed: boolean) {
  if (completed) return "Signed by everyone";
  if (total === 0) return "Nobody asked yet";
  return `${signed} of ${total} signed`;
}

export const fileUrl = (id: string, token?: string) =>
  `/api/documents/${id}/file${token ? `?t=${encodeURIComponent(token)}` : ""}`;

export const downloadUrl = (
  id: string,
  kind: "file" | "asice" | "report",
  token?: string,
) => {
  const params = new URLSearchParams();
  if (token) params.set("t", token);
  if (kind === "file") params.set("download", "1");
  const query = params.toString();
  return `/api/documents/${id}/${kind}${query ? `?${query}` : ""}`;
};

export const previewable = (mime: string) =>
  /^(application\/pdf|image\/(png|jpeg|gif|webp)|text\/plain)$/.test(mime);
