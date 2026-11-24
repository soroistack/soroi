import { z } from "zod/v4";
import { createToken } from "~/features/access-tokens/server/service";
import { signupInput } from "~/features/accounts/accounts";
import { createUser, userByUsername } from "~/features/accounts/server/service";

const cliInput = z.discriminatedUnion("command", [
  z.object({
    command: z.literal("user create"),
    username: z.string(),
    email: z.string(),
    password: z.string(),
  }),
  z.object({
    command: z.literal("token create"),
    username: z.string(),
    name: z.string(),
  }),
]);

// `plaingit user create` and `plaingit token create`. gitd runs the web binary with PLAINGIT_CLI set, because
// the web app owns the database. It returns the exit code.
export async function runCli(raw: string) {
  const input = cliInput.parse(JSON.parse(raw));
  if (input.command === "user create") {
    const res = await createUser(signupInput.parse(input));
    if (!res.ok) {
      console.error(`plaingit: ${res.message}`);
      return 1;
    }
    console.log(
      `Created user ${res.value.username} (admin: ${res.value.isAdmin})`,
    );
    return 0;
  }
  const user = await userByUsername(input.username);
  if (!user) {
    console.error(`plaingit: no user ${JSON.stringify(input.username)}`);
    return 1;
  }
  const res = await createToken(user.id, input.name);
  if (!res.ok) {
    console.error(`plaingit: ${res.message}`);
    return 1;
  }
  // Only the token, so scripts can read it.
  console.log(res.token);
  return 0;
}
