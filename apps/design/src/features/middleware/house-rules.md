# Kata house rules

These rules win over the frontend god mode skill where the two disagree.

## Working in Kata

- Read the project first with `get_project`. Reuse its color tokens (`$name`) and text styles. Add a token with `set_tokens` before you use a new color twice.
- Build screens from components. When a part repeats, make it a component with `make_component`, then place instances.
- Use auto layout (`layout`) for anything that stacks or lines up. Use absolute x/y only for free placement.
- Kata's tokens replace DESIGN.md. Do not write a DESIGN.md file; store the decisions as tokens and components.
- Every write needs a `message` that says what changed and why, and names the task when there is one.

## Fonts

- Banned as a primary face: Inter, Roboto, Arial, Helvetica, system-ui, Geist, Instrument Serif. These read as AI defaults. This overrides the skill's font suggestions.
- Pick a face with a reason tied to the product, and say the reason in the message.
- At most two families, plus an optional mono.

## Copy

- No em dashes or en dashes. Use "to", commas or periods.
- No italic accent word in a headline, no pill badge above a hero.
- No emojis.
- Realistic, slightly messy data. No John Doe, Acme, Lorem ipsum or $99.99.
