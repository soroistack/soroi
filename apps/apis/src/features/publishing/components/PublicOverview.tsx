import { useSite } from "~/features/publishing/components/use-site";
import { Overview } from "~/features/reference/components/Overview";

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function PublicOverview() {
  const { slug, updatedAt, outline } = useSite();
  return (
    <Overview
      base={{ kind: "public", slug }}
      outline={outline}
      footer={
        <p className="text-fg-subtle text-caption">
          Changed on {dayFormat.format(updatedAt)}
        </p>
      }
    />
  );
}
