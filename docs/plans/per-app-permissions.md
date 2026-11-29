# Per-app permissions (idea, 2026-11-29)

Today a Soroi workspace has one role per person (owner, admin, member), and every app reads it.

Later, per the owner:
- Each app (Deploy, Git, Secrets, ...) has its own roles or permissions, e.g. who may approve Deploy plans.
- People who can manage a workspace invite others and assign their permissions per app by hand.
- Soroi Account settings show one place to manage permissions for every app, for each workspace where you may manage others.

Open: where per-app grants live (the `auth` schema next to members, or a new account table that apps read), and how apps declare their permission names.
