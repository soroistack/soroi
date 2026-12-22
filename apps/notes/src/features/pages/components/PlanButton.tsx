import type { PagePlan } from "~/features/pages/plan";
import { useState } from "react";
import { tickedWhen } from "@soroi/suite/notes-plan";
import { Button, cn } from "@soroi/ui";
import { useNavigate } from "@tanstack/react-router";
import { CalendarDays, CircleCheck, Circle } from "lucide-react";
import { PlanDialog } from "~/features/pages/components/PlanDialog";
import { useSetPlan } from "~/features/pages/components/use-set-plan";
import { whenLabel } from "~/features/pages/plan";

// The page's date in the header, and a tick when the page is a task.
export function PlanButton({
  pageId,
  plan,
  today,
}: {
  pageId: string;
  plan: PagePlan | null;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { save, pending } = useSetPlan(pageId);
  const isTask = plan?.done === true || plan?.done === false;

  return (
    <>
      {isTask ? (
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={plan.done === true}
          disabled={pending}
          onClick={() =>
            void save({
              when: plan.done ? plan.when : tickedWhen(plan.when, today),
              done: !plan.done,
            }).then(() => {
              if (!plan.done) void navigate({ to: "/tasks" });
            })
          }
          className={cn(plan.done && "text-accent")}
        >
          {plan.done ? <CircleCheck /> : <Circle />}
          {plan.done ? "Done" : "Mark done"}
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        className={cn(plan?.when && "text-fg")}
      >
        <CalendarDays />
        {isTask ? "Due " : ""}
        {plan?.when ? whenLabel(plan.when) : isTask ? "date" : "Date"}
      </Button>
      {open ? (
        <PlanDialog
          plan={plan}
          today={today}
          pending={pending}
          onClose={() => setOpen(false)}
          onSave={(next) => void save(next).then(() => setOpen(false))}
        />
      ) : null}
    </>
  );
}
