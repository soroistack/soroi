import type { ListState } from "~/features/threads/components/list-state";
import { useState } from "react";
import { Outlet } from "@tanstack/react-router";
import {
  EMPTY_LIST,
  ListStateContext,
} from "~/features/threads/components/list-state";

export function MailLayout() {
  const [state, setState] = useState<ListState>(EMPTY_LIST);
  return (
    <ListStateContext value={{ state, setState }}>
      <Outlet />
    </ListStateContext>
  );
}
