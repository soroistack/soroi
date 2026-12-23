export async function uploadDraftFile(draftId: string, file: File) {
  const query = new URLSearchParams({ draft: draftId, name: file.name });
  const response = await fetch(`/api/draft-file?${query}`, {
    method: "PUT",
    headers: { "content-type": file.type || "application/octet-stream" },
    body: file,
  });
  if (response.ok) return;
  const answer = (await response.json().catch(() => null)) as {
    message?: string;
  } | null;
  throw new Error(answer?.message ?? `${file.name} was not uploaded.`);
}
