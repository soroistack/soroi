import type { Endpoint, Flow } from "~/features/api-doc/api-doc";
import { apiDocSchema } from "~/features/api-doc/api-doc";

// A made-up API that rents out saunas by the sea. Every demo on the page shows a part of it.
export const demoApi = apiDocSchema.parse({
  name: "Võsu Saunad API",
  servers: [
    { name: "Live", url: "https://api.vosusaunad.test" },
    { name: "Staging", url: "https://staging.vosusaunad.test" },
  ],
  headers: { Authorization: "Bearer {{token}}" },
  endpoints: [
    {
      method: "GET",
      path: "/saunas/{id}/free",
      name: "Find a free time",
      group: "Bookings",
      about: "Free hours of one day.",
      source: "src/routes/saunas.ts:14",
      params: [
        {
          name: "id",
          in: "path",
          type: "string",
          required: true,
          example: "rannasaun",
        },
        {
          name: "day",
          in: "query",
          type: "date",
          required: true,
          example: "2026-08-14",
        },
      ],
      responses: [
        {
          status: 200,
          example: { day: "2026-08-14", free: ["15:00", "18:00", "21:00"] },
        },
        { status: 404, example: { error: "No such sauna" } },
      ],
    },
    {
      method: "POST",
      path: "/bookings",
      name: "Book a sauna",
      group: "Bookings",
      about: "Holds the sauna for 20 minutes, until it is paid.",
      source: "src/routes/bookings.ts:8",
      auth: true,
      body: {
        fields: [
          { name: "sauna", type: "string", required: true },
          { name: "start", type: "date and time", required: true },
          { name: "hours", type: "integer", required: true, about: "2 to 8" },
        ],
        example: { sauna: "rannasaun", start: "2026-08-14T18:00", hours: 3 },
      },
      responses: [
        { status: 201, example: { id: 731, state: "held", total: 13500 } },
        { status: 409, example: { error: "Somebody was faster" } },
      ],
      save: { bookingId: "body.id" },
    },
    {
      method: "POST",
      path: "/bookings/{id}/payment",
      name: "Pay for a booking",
      group: "Bookings",
      about: "Gives the page where the guest pays.",
      source: "src/routes/payments.ts:21",
      auth: true,
      params: [
        {
          name: "id",
          in: "path",
          type: "integer",
          required: true,
          example: 731,
        },
      ],
      body: {
        fields: [
          {
            name: "method",
            type: "string",
            required: true,
            options: ["card", "bank"],
          },
        ],
        example: { method: "bank" },
      },
      responses: [
        { status: 200, example: { url: "https://pay.example/s/4Tm9" } },
      ],
    },
    {
      method: "PUT",
      path: "/admin/prices",
      name: "Change the prices",
      group: "Back office",
      source: "src/routes/admin.ts:40",
      auth: true,
      responses: [{ status: 200 }],
    },
    {
      method: "POST",
      path: "/admin/refunds",
      name: "Give money back",
      group: "Back office",
      source: "src/routes/admin.ts:66",
      auth: true,
      responses: [{ status: 201 }],
    },
  ],
  flows: [
    {
      id: "book",
      name: "Book and pay",
      steps: [
        {
          call: "GET /saunas/{id}/free",
          note: "Find a free time",
          expect: 200,
        },
        { call: "POST /bookings", note: "Hold the sauna", expect: 201 },
        {
          call: "POST /bookings/{id}/payment",
          note: "Send the guest to pay",
          params: { id: "{{bookingId}}" },
          expect: 200,
        },
      ],
    },
    {
      id: "refund",
      name: "Refund a rainy day",
      steps: [{ call: "POST /admin/refunds", expect: 201 }],
    },
  ],
});

export const demoEndpoints = demoApi.endpoints as Endpoint[];
export const demoFlows = demoApi.flows as Flow[];
export const demoOutline = {
  servers: demoApi.servers!.slice(0, 1),
  headers: demoApi.headers!,
};

export const demoEndpoint = (path: string) =>
  demoEndpoints.find((endpoint) => endpoint.path === path)!;
