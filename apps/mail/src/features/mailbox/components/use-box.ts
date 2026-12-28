import { useParams } from "@tanstack/react-router";

/** The number of the open e-mail address, from the address of the page. */
export function useBox() {
  return Number(useParams({ strict: false }).box ?? 1);
}
