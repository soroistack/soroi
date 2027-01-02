import type { ButtonProps } from "~/ui/Button";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";

export function ExpiredButton({ size }: { size?: ButtonProps["size"] }) {
  return (
    <Button disabled size={size}>
      <span>
        Expired
        <span className={cn(size === "sm" && "max-sm:hidden")}>
          , nobody answered in time
        </span>
      </span>
    </Button>
  );
}
