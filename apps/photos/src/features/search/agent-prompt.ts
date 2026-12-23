// The prompt a person pastes into their own agent (Claude Code or another MCP client) to label photos.
export const LABEL_PROMPT =
  "Use the Soroi Photos tools to label my photos. Call photos_search_photos with unlabeled: true, look at each photo with photos_get_photo, then save a short description, 3 to 8 lowercase labels (things, animals, places, events, like dog, beach, birthday) and the place name with photos_describe_photos. Keep going until no unlabeled photos are left.";
