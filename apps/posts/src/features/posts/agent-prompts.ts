// Ready prompts for the user's own AI agent. The app calls no model: the agent does the work over MCP.
// Each prompt names the post by title and id, so the agent finds it without guessing.

interface PromptPost {
  id: string;
  title: string;
}

function target(post: PromptPost) {
  return `the post “${post.title}” (id ${post.id})`;
}

export function agentPrompts(
  post: PromptPost,
  picked: { name: string } | null,
  hasDesigns: boolean,
) {
  if (!hasDesigns) {
    return [
      {
        label: "First designs",
        text: `In Soroi Posts, make 4 different designs and 4 copies for ${target(post)}. Read get_design_guide first.`,
      },
    ];
  }
  return [
    {
      label: "Variants",
      text: `In Soroi Posts, make 3 bolder variants of the design “${picked?.name ?? "that I picked"}” in ${target(post)}.`,
    },
    {
      label: "Copy",
      text: `In Soroi Posts, write 3 more copies for ${target(post)}. Shorter than the ones it has.`,
    },
    {
      label: "Sizes",
      text: `In Soroi Posts, lay out every size of the design “${picked?.name ?? "that I picked"}” in ${target(post)}, the story and the 728x90 banner too.`,
    },
    {
      label: "Change",
      text: `In Soroi Posts, change the picked design of ${target(post)}: bigger headline, calmer background.`,
    },
  ];
}
