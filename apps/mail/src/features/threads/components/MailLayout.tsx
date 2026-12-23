import { Outlet } from "@tanstack/react-router";
import { FolderBar } from "~/features/threads/components/FolderBar";

export function MailLayout() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <FolderBar />
      <Outlet />
    </div>
  );
}
