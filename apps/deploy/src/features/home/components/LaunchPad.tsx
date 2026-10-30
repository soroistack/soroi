import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { buttonVariants } from "~/ui/button-variants";

// The empty orbit map: a pad, a rocket and the orbit it will take.
export function LaunchPad() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 py-4">
      <svg
        viewBox="0 0 240 150"
        className="w-full max-w-72"
        role="img"
        aria-label="An empty launch pad"
      >
        <path
          d="M30 118 A92 74 0 0 1 210 118"
          fill="none"
          stroke="var(--color-line-strong)"
          strokeDasharray="3 6"
        />
        <circle
          cx="210"
          cy="118"
          r="3"
          fill="var(--color-flare)"
          className="status-pulse-fast"
        />
        <line
          x1="70"
          x2="170"
          y1="128"
          y2="128"
          stroke="var(--color-line-strong)"
        />
        <line x1="96" x2="96" y1="128" y2="84" stroke="var(--color-line)" />
        <line x1="96" x2="112" y1="96" y2="96" stroke="var(--color-line)" />
        <path
          d="M120 70 C128 80 129 96 128 116 L112 116 C111 96 112 80 120 70 Z"
          fill="var(--color-surface-solid)"
          stroke="var(--color-ion)"
          strokeOpacity="0.7"
        />
        <circle
          cx="120"
          cy="92"
          r="3.5"
          fill="none"
          stroke="var(--color-ion)"
        />
        <path
          d="M112 108 L105 120 L112 116 M128 108 L135 120 L128 116"
          fill="none"
          stroke="var(--color-ion)"
          strokeOpacity="0.7"
        />
        <ellipse
          cx="120"
          cy="128"
          rx="26"
          ry="3"
          fill="var(--color-ion)"
          opacity="0.12"
        />
      </svg>
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-fg-muted max-w-[34ch] text-sm">
          Your servers show up here as planets, with your apps in orbit.
        </p>
        <Link
          to="/launch"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          <Sparkles />
          Set up a project
        </Link>
      </div>
    </div>
  );
}
