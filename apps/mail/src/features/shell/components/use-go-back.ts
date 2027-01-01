import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { boxName } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";

export function useGoBack() {
  const router = useRouter();
  const navigate = useNavigate();
  const canGoBack = useCanGoBack();
  const box = useBox();
  return () => {
    if (canGoBack) router.history.back();
    else void navigate({ to: "/mail/$box", params: { box: boxName(box) } });
  };
}
