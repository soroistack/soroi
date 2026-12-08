import { toast } from "sonner";

export function copyText(text: string, done: string) {
  navigator.clipboard.writeText(text).then(
    () => toast.success(done),
    () => toast.error("Could not copy. Check the browser's clipboard access."),
  );
}
