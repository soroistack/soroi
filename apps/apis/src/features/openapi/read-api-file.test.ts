import { expect, it } from "vitest";
import { readApiFile } from "~/features/openapi/read-api-file";
import { parseDoc } from "~/features/projects/server/service";

const spec = {
  openapi: "3.1.0",
  info: { title: "Raamatukogu" },
  servers: [{ url: "https://api.raamat.test" }],
  components: {
    securitySchemes: { login: { type: "http", scheme: "bearer" } },
    schemas: {
      Book: {
        type: "object",
        required: ["title"],
        properties: {
          title: { type: "string", example: "Rehepapp" },
          // A schema that holds itself.
          sequels: {
            type: "array",
            items: { $ref: "#/components/schemas/Book" },
          },
        },
      },
    },
  },
  paths: {
    "/books": {
      post: {
        summary: "Add a book",
        tags: ["Books"],
        security: [{ login: [] }],
        requestBody: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Book" },
            },
          },
        },
        responses: { "201": { description: "Added" }, default: {} },
      },
    },
  },
};

it("reads an OpenAPI 3 file", () => {
  const doc = parseDoc(readApiFile(JSON.stringify(spec)));
  expect(doc.headers).toEqual({ Authorization: "Bearer {{token}}" });
  expect(doc.endpoints).toMatchObject([
    {
      method: "POST",
      path: "/books",
      name: "Add a book",
      group: "Books",
      auth: true,
      body: {
        fields: [
          { name: "title", type: "string", required: true },
          { name: "sequels", type: "array of object" },
        ],
        example: { title: "Rehepapp" },
      },
      responses: [{ status: 201, about: "Added" }],
    },
  ]);
});

it("says what to do with a Swagger 2 file", () => {
  expect(() => readApiFile('{"swagger":"2.0"}')).toThrow("Convert it");
});
