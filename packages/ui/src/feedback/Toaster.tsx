import { Toaster as Sonner } from "sonner";
import { buttonVariants } from "../buttons/button-variants";

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-90 max-w-full items-start gap-3 rounded-control border border-line-strong bg-surface p-3.5 text-sm text-fg shadow-menu",
          content: "min-w-0 flex-1",
          title: "font-medium",
          description: "text-caption text-fg-muted",
          icon: "mt-0.5 [&_svg]:size-4",
          actionButton: `${buttonVariants({ variant: "secondary", size: "sm" })} -my-1.5 self-center`,
          success: "[&_[data-icon]]:text-accent",
          error: "[&_[data-icon]]:text-danger",
        },
      }}
    />
  );
}
