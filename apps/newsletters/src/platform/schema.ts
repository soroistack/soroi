import * as blocks from "~/features/blocks/server/schema";
import * as contacts from "~/features/contacts/server/schema";
import * as newsletters from "~/features/newsletters/server/schema";
import * as settings from "~/features/settings/server/schema";

export const schema = {
  ...contacts,
  ...blocks,
  ...newsletters,
  ...settings,
};
