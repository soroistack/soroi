import { useParams } from "@tanstack/react-router";

export function useBox() {
  return Number(useParams({ strict: false }).box ?? 1);
}
