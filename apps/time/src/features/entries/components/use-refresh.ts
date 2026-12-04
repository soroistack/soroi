import { useQueryClient } from "@tanstack/react-query";

// After a change to time entries, every view that shows hours may be out of date: the week, the team,
// the export, the clean-up list and question threads. The app is small, so it refetches them all.
export function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}
