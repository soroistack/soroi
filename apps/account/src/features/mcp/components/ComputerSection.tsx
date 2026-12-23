import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { removeComputer } from "~/features/mcp/functions";
import { Button } from "~/ui/Button";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

export function ComputerSection({
  computer,
}: {
  computer: { name: string; online: boolean; tools: string[] };
}) {
  const router = useRouter();

  async function remove() {
    const result = await removeComputer();
    if (!result.ok) return void toast.error("Reload the page and try again.");
    toast.success("Cut off. Turn it on again on the computer itself.");
    await router.invalidate();
  }

  return (
    <Section
      title="Your computer"
      description="Agents with Computer turned on below can use it. What they may do is set on the computer, in Tailor, Claude."
      actions={
        <Button size="sm" onClick={() => void remove()}>
          Cut access
        </Button>
      }
    >
      <SettingRow
        label={`${computer.name}, ${computer.online ? "online" : "offline"}`}
        value={
          computer.tools.length > 0
            ? computer.tools.join(", ")
            : "No tools allowed yet."
        }
      />
    </Section>
  );
}
