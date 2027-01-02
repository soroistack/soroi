import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "glass flex font-sans w-[min(360px,calc(100vw-2rem))] items-start gap-3 rounded-control p-3.5 text-sm text-fg shadow-[0_16px_48px_-12px_oklch(0.05_0.03_262/0.7)]",
          title: "font-medium",
          description: "text-fg-muted text-[0.8125rem]",
          icon: "mt-0.5 [&_svg]:size-4",
          success: "[&_[data-icon]]:text-ion",
          error: "[&_[data-icon]]:text-danger",
          warning: "[&_[data-icon]]:text-flare",
          info: "[&_[data-icon]]:text-fg-muted",
          actionButton:
            "ml-auto rounded-chip bg-ion px-2 py-1 text-xs font-medium text-ion-ink",
          cancelButton:
            "ml-auto rounded-chip bg-raised px-2 py-1 text-xs text-fg-muted",
        },
      }}
    />
  );
}
