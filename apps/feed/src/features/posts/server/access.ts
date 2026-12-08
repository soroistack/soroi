import type { AnyColumn } from "drizzle-orm";
import type { Actor } from "~/features/groups/server/access";
import { sql } from "drizzle-orm";

// A post shows to the members of the groups it went to, and always to its author.
// Every query that reads posts, comments, reactions or files goes through this.
export function canSeePost(postId: AnyColumn, actor: Actor) {
  return sql`(
    exists (
      select 1 from feed.post_group pg
      join feed.member m on m.group_id = pg.group_id and m.user_id = ${actor.userId}
      where pg.post_id = ${postId}
    )
    or exists (select 1 from feed.post p where p.id = ${postId} and p.author_id = ${actor.userId})
  )`;
}
