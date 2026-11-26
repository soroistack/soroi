---
title: Install with AI
description: Pick your setup, then give the prompt to your coding agent.
---

# Install with AI

The docs are written so a coding agent can follow them. Open the **[install builder](/install)**, tick what you need, and copy the prompt or download it as `install.md`:

- your framework: TanStack Start, Next.js, Hono, or any framework with a web `Request`;
- your database driver;
- sign-in methods, access rules and modules;
- extras: a settings page, dev login, tests.

Give the prompt to Claude Code, Cursor or any agent that can read URLs and edit files. A builder link keeps your choices in the URL, so you can share a setup.

## What the agent reads

| File | Contents |
| --- | --- |
| [`/llms.txt`](/llms.txt) | A short index of the docs with links |
| [`/llms-full.txt`](/llms-full.txt) | Every docs page in one plain-text file |
| `node_modules/@kaaarel/auth/AGENTS.md` | The API reference and the rules, shipped with the package |

Every docs page also has a Markdown version: add `.md` to its URL.
