import { useLocation, useRouter } from "@tanstack/react-router";

declare module "@tanstack/react-router" {
  interface HistoryState {
    // Set when the board opened the issue. Back then returns to that board entry, with its filters and scroll.
    fromBoard?: boolean;
  }
}

export function useBackToBoard() {
  const router = useRouter();
  const fromBoard = useLocation({ select: (l) => l.state.fromBoard });
  return () => {
    if (fromBoard) router.history.back();
    else void router.navigate({ to: "/" });
  };
}
