import accessibility from "~/features/middleware/god-mode/accessibility.md?raw";
import antiSlop from "~/features/middleware/god-mode/anti-slop.md?raw";
import bento from "~/features/middleware/god-mode/bento-engine.md?raw";
import color from "~/features/middleware/god-mode/color.md?raw";
import components from "~/features/middleware/god-mode/components.md?raw";
import copy from "~/features/middleware/god-mode/copy.md?raw";
import layout from "~/features/middleware/god-mode/layout.md?raw";
import motion from "~/features/middleware/god-mode/motion.md?raw";
import skill from "~/features/middleware/god-mode/SKILL.md?raw";
import typography from "~/features/middleware/god-mode/typography.md?raw";
import houseRules from "~/features/middleware/house-rules.md?raw";

// The skill's reference files, by the topic names MCP clients pass to get_design_rules.
export const RULE_TOPICS = {
  typography,
  color,
  layout,
  motion,
  components,
  "bento-engine": bento,
  accessibility,
  copy,
  "anti-slop": antiSlop,
} as const;

export type RuleTopic = keyof typeof RULE_TOPICS;

// The skill's front matter and title are for Claude Code's skill loader, not for the reader.
function withoutFrontMatter(text: string) {
  return text
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .trim()
    .replace(/^# Frontend God Mode\n+/, "");
}

// The prompt middleware: house rules win over the skill where the two disagree.
export function composeDesignRules(input: { topic?: RuleTopic }) {
  if (input.topic) return withoutFrontMatter(RULE_TOPICS[input.topic]);
  return [
    houseRules.trim(),
    `# Design quality\n\nThe rules below apply to every option. Their reference files are topics of get_design_rules: ${Object.keys(RULE_TOPICS).join(", ")}. Read the ones the task needs.\n\n${withoutFrontMatter(skill)}`,
  ].join("\n\n---\n\n");
}
