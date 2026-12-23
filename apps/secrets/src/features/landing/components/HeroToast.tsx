import { peeter, seenItems } from "~/features/landing/demo-team";

// The message after the revoke. It takes the place of the button.
export function HeroToast({ shown }: { shown: boolean }) {
  return (
    <div
      data-here={shown || undefined}
      className="secrets-toast bg-raised rounded-control absolute top-0 left-0 px-4 py-2.5 text-sm sm:right-0 sm:left-auto sm:text-right"
    >
      <p className="font-medium">{peeter.name} has no access now</p>
      <p>
        <span data-link="list" className="text-accent inline-block font-medium">
          {seenItems.length} secrets to rotate
        </span>
      </p>
    </div>
  );
}
