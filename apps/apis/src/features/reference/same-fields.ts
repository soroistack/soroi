import type { ResponseInfo } from "~/features/api-doc/api-doc";

export function statusWithSameFields(responses: ResponseInfo[], at: number) {
  const fields = JSON.stringify(responses[at]?.fields);
  return responses
    .slice(0, at)
    .find((item) => item.fields && JSON.stringify(item.fields) === fields)
    ?.status;
}
