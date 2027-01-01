import { useParams } from "@tanstack/react-router";
import { boxNumber } from "~/features/mailbox/box-name";

export function useBox() {
  return boxNumber(useParams({ strict: false }).box);
}
