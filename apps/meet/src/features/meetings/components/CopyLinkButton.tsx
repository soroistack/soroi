import { Button } from "@soroi/ui";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { meetingLink } from "~/features/meetings/links";

export function CopyLinkButton({
  code,
  label = "Copy link",
  size = "sm",
}: {
  code: string;
  label?: string;
  size?: "sm" | "md";
}) {
  return (
    <Button
      size={size}
      variant="ghost"
      onClick={() => {
        void navigator.clipboard
          .writeText(meetingLink(code))
          .then(() => toast.success("Link copied."))
          .catch(() => toast.error("Could not copy. Copy the address bar."));
      }}
    >
      <Link2 />
      {label}
    </Button>
  );
}
