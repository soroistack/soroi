import { describe, expect, it } from "vitest";
import {
  decodeMentions,
  encodeMentions,
  mentionedIds,
} from "~/features/messages/mentions";

const mari = {
  userId: "11111111-1111-4111-8111-111111111111",
  name: "Mari Tamm",
  email: "mari@soroi.test",
};
const marika = {
  userId: "22222222-2222-4222-8222-222222222222",
  name: "Marika",
  email: "marika@soroi.test",
};
const people = [mari, marika];

describe("encodeMentions", () => {
  it("turns full names, e-mail names and e-mails into tokens", () => {
    expect(encodeMentions("hi @Mari Tamm and @marika!", people)).toBe(
      `hi <@${mari.userId}> and <@${marika.userId}>!`,
    );
    expect(encodeMentions("@mari can you look", people)).toBe(
      `<@${mari.userId}> can you look`,
    );
    expect(encodeMentions("cc @marika@soroi.test", people)).toBe(
      `cc <@${marika.userId}>`,
    );
  });

  it("leaves e-mail addresses and unknown names alone", () => {
    expect(encodeMentions("write to x@mari.ee", people)).toBe(
      "write to x@mari.ee",
    );
    expect(encodeMentions("@Marikas list", people)).toBe("@Marikas list");
    expect(encodeMentions("@nobody", people)).toBe("@nobody");
  });

  it("finds names inside formatting, not in code or addresses", () => {
    expect(encodeMentions("_@Mari Tamm_ and **@marika**", people)).toBe(
      `_<@${mari.userId}>_ and **<@${marika.userId}>**`,
    );
    const kept = "`@mari` https://social.dev/@mari x_@mari @mari_x";
    expect(encodeMentions(kept, people)).toBe(kept);
  });

  it("goes back to names for editing", () => {
    const body = encodeMentions("@Mari Tamm look", people);
    expect(mentionedIds(body)).toEqual([mari.userId]);
    expect(decodeMentions(body, () => "Mari Tamm")).toBe("@Mari Tamm look");
  });
});
