import { Toaster as Sonner } from "sonner";

// Mount once inside the shell. Show toasts with `toast()` from this package.
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-[min(22.5rem,calc(100vw-2rem))] items-start gap-3 rounded-control border border-line bg-surface p-3.5 text-sm text-fg shadow-popup",
          title: "font-medium",
          description: "text-fg-muted text-xs",
          icon: "mt-0.5 [&_svg]:size-4",
          success: "[&_[data-icon]]:text-success",
          error: "[&_[data-icon]]:text-danger",
          warning: "[&_[data-icon]]:text-warning",
          info: "[&_[data-icon]]:text-info",
          actionButton:
            "ml-auto rounded-chip bg-accent px-2 py-1 text-xs font-medium text-accent-fg",
          cancelButton:
            "ml-auto rounded-chip bg-muted px-2 py-1 text-xs text-fg-muted",
        },
      }}
    />
  );
}
