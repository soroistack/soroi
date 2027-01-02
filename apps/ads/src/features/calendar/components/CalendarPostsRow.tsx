import type { CalendarData } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";

// The page posts of the month, one mark per post on the day it went out.
export function CalendarPostsRow({ data }: { data: CalendarData }) {
  return (
    <>
      <p className="text-fg-muted py-1.5 pr-3 text-sm">Posts</p>
      {data.days.map((day) => (
        <div
          key={day}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5"
        >
          {data.posts
            .filter((post) => post.day === day)
            .map((post) => (
              <Link
                key={post.id}
                to="/accounts"
                hash={`post-${post.id}`}
                title={post.text}
                aria-label={post.text}
                className={cn(
                  "size-2.5 rounded-full transition-transform hover:scale-125",
                  post.network === "facebook" ? "bg-meta" : "bg-instagram",
                )}
              />
            ))}
        </div>
      ))}
    </>
  );
}
