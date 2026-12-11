import { useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { useNavigate } from "@tanstack/react-router";
import { Upload } from "lucide-react";
import { toast } from "sonner";

export function UploadButton() {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    try {
      const response = await fetch(
        `/api/upload?name=${encodeURIComponent(file.name)}`,
        {
          method: "PUT",
          headers: { "content-type": file.type || "application/octet-stream" },
          body: file,
        },
      );
      const body = (await response.json()) as { id?: string; message?: string };
      if (!response.ok || !body.id)
        throw new Error(body.message ?? "The upload failed. Try again.");
      await navigate({
        to: "/d/$documentId",
        params: { documentId: body.id },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
      <Button
        variant="primary"
        loading={busy}
        onClick={() => input.current?.click()}
      >
        <Upload />
        Upload a document
      </Button>
    </>
  );
}
