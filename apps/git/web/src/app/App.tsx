import { useRouter } from "./router";
import { Shell } from "../layout/Shell";
import { PageView } from "./PageView";

export function App() {
  const { page, pending } = useRouter();
  return (
    <Shell page={page} pending={pending}>
      <PageView page={page} />
    </Shell>
  );
}
