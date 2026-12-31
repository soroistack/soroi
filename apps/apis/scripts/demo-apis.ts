import type { ApiDocInput } from "~/features/api-doc/api-doc";

// Made-up APIs for local work and landing shots.
const order = {
  id: 1184,
  status: "waiting",
  total: 940,
  items: [
    { productId: 12, name: "Flat white", count: 2, price: 380 },
    { productId: 31, name: "Cardamom bun", count: 1, price: 180 },
  ],
  pickupAt: "2026-07-14T09:40:00+03:00",
};

const orderId = {
  name: "id",
  in: "path" as const,
  type: "integer",
  required: true,
  about: "The number of the order",
  example: 1184,
};

export const cafe: ApiDocInput = {
  name: "Rannakohvik API",
  about:
    "Menu, orders and payments of the Rannakohvik cafés in Pärnu, Haapsalu and Kuressaare. Use it to order ahead from your own app or from a screen on the table.",
  watch: ["src/routes", "src/webhooks"],
  servers: [
    { name: "Local", url: "http://localhost:4000" },
    { name: "Staging", url: "https://staging-api.rannakohvik.test" },
    { name: "Live", url: "https://api.rannakohvik.test", live: true },
  ],
  headers: { Authorization: "Bearer {{token}}" },
  values: [
    {
      name: "token",
      about: "comes from the sign-in endpoint and works for 12 hours.",
      secret: true,
    },
    { name: "staffKey", about: "Only for the back office", secret: true },
  ],
  endpoints: [
    {
      method: "POST",
      path: "/sessions",
      name: "Sign in",
      group: "Customers",
      about:
        "Gives a token for a customer. Five wrong passwords in a row lock the account for 15 minutes.",
      source: "src/routes/sessions.ts:18",
      body: {
        fields: [
          { name: "email", type: "string", required: true },
          { name: "password", type: "string", required: true },
        ],
        example: { email: "grete.saar@kodupost.ee", password: "{{password}}" },
      },
      responses: [
        {
          status: 201,
          about: "The token and the customer it belongs to",
          example: {
            token: "rk_example",
            expiresAt: "2026-07-14T21:05:00+03:00",
            customer: { id: 208, name: "Grete Saar" },
          },
        },
        { status: 401, about: "The e-mail or password is wrong" },
        { status: 429, about: "Too many wrong passwords. Wait 15 minutes" },
      ],
      cases: [
        { name: "Grete signs in", expect: 201 },
        {
          name: "Wrong password",
          body: { email: "grete.saar@kodupost.ee", password: "nope" },
          expect: 401,
        },
        {
          name: "No password",
          body: { email: "grete.saar@kodupost.ee" },
          expect: 422,
        },
      ],
      save: { token: "body.token" },
    },
    {
      method: "GET",
      path: "/cafes",
      name: "List cafés",
      group: "Menu",
      about: "Every café with its opening hours today.",
      source: "src/routes/cafes.ts:9",
      responses: [
        {
          status: 200,
          example: [
            { id: "parnu", name: "Pärnu rand", open: "08:00", close: "22:00" },
            {
              id: "haapsalu",
              name: "Haapsalu promenaad",
              open: "09:00",
              close: "20:00",
            },
          ],
        },
      ],
      cases: [{ name: "All cafés", expect: 200 }],
    },
    {
      method: "GET",
      path: "/cafes/{cafe}/menu",
      name: "Read a menu",
      group: "Menu",
      about:
        "What a café sells right now, with prices in cents. Sold out products stay in the list with stock 0.",
      source: "src/routes/menu.ts:22",
      params: [
        {
          name: "cafe",
          in: "path",
          type: "string",
          required: true,
          about: "The id from the list of cafés",
          example: "parnu",
        },
        {
          name: "kind",
          in: "query",
          type: "string",
          about: "Only one kind of product",
          options: ["coffee", "tea", "pastry", "lunch"],
          example: "coffee",
        },
        {
          name: "lang",
          in: "query",
          type: "string",
          about: "The language of the names. Estonian without it",
          options: ["et", "en", "fi"],
          example: "en",
        },
      ],
      responses: [
        {
          status: 200,
          example: {
            cafe: "parnu",
            products: [
              {
                id: 12,
                name: "Flat white",
                kind: "coffee",
                price: 380,
                stock: 40,
              },
              {
                id: 31,
                name: "Cardamom bun",
                kind: "pastry",
                price: 180,
                stock: 7,
              },
              {
                id: 44,
                name: "Rhubarb cake",
                kind: "pastry",
                price: 420,
                stock: 0,
              },
            ],
          },
        },
        {
          status: 404,
          about: "No café has this id",
          example: { error: "No such café" },
        },
      ],
      cases: [
        { name: "Pärnu", expect: 200 },
        {
          name: "A café that does not exist",
          params: { cafe: "tartu" },
          expect: 404,
        },
      ],
    },
    {
      method: "POST",
      path: "/orders",
      name: "Create an order",
      group: "Orders",
      about:
        "Takes the products out of stock at once. The order waits 15 minutes for its payment, then it is cancelled and the products go back.",
      source: "src/routes/orders.ts:42",
      auth: true,
      params: [
        {
          name: "Idempotency-Key",
          in: "header",
          type: "string",
          about: "The same key never makes a second order",
          example: "table-7-0940",
        },
      ],
      body: {
        type: "json",
        fields: [
          {
            name: "cafe",
            type: "string",
            required: true,
            about: "The id of the café",
          },
          { name: "items[].productId", type: "integer", required: true },
          {
            name: "items[].count",
            type: "integer",
            required: true,
            about: "1 to 20",
          },
          {
            name: "pickupAt",
            type: "date and time",
            about:
              "At least 10 minutes from now. As soon as possible without it",
          },
          {
            name: "note",
            type: "string",
            about: "For the barista, up to 200 characters",
          },
        ],
        example: {
          cafe: "parnu",
          items: [
            { productId: 12, count: 2 },
            { productId: 31, count: 1 },
          ],
          note: "Oat milk, please",
        },
      },
      responses: [
        {
          status: 201,
          about: "The new order. Total is in cents",
          example: order,
        },
        { status: 401, about: "The token is missing or too old" },
        {
          status: 422,
          about: "A product is sold out or unknown",
          example: { error: "Not enough in stock", productId: 44, left: 0 },
        },
      ],
      cases: [
        { name: "Two flat whites and a bun", expect: 201 },
        {
          name: "Sold out cake",
          body: { cafe: "parnu", items: [{ productId: 44, count: 1 }] },
          expect: 422,
        },
        {
          name: "Empty order",
          body: { cafe: "parnu", items: [] },
          expect: 422,
        },
        { name: "Not signed in", auth: false, expect: 401 },
      ],
      save: { orderId: "body.id" },
    },
    {
      method: "GET",
      path: "/orders/{id}",
      name: "Read an order",
      group: "Orders",
      about: "Customers see only their own orders.",
      source: "src/routes/orders.ts:88",
      auth: true,
      params: [orderId],
      responses: [
        { status: 200, example: { ...order, status: "paid", number: "K47" } },
        { status: 404, about: "No such order, or it belongs to somebody else" },
      ],
      cases: [
        { name: "Own order", expect: 200 },
        { name: "Somebody else's order", params: { id: 1 }, expect: 404 },
      ],
    },
    {
      method: "POST",
      path: "/orders/{id}/payment",
      name: "Pay for an order",
      group: "Orders",
      about:
        "Starts the payment and gives the page where the customer pays. The order is paid when its status says so, not when the customer comes back.",
      source: "src/routes/payments.ts:31",
      auth: true,
      params: [orderId],
      body: {
        fields: [
          {
            name: "method",
            type: "string",
            required: true,
            options: ["card", "bank"],
          },
          {
            name: "returnUrl",
            type: "string",
            required: true,
            about: "Where the customer goes after paying",
          },
        ],
        example: { method: "bank", returnUrl: "https://kohvik.example/thanks" },
      },
      responses: [
        {
          status: 200,
          about: "Send the customer to url",
          example: {
            url: "https://pay.example/s/8Kq2",
            expiresAt: "2026-07-14T09:55:00+03:00",
          },
        },
        { status: 409, about: "The order is paid or cancelled" },
      ],
      cases: [{ name: "Bank link", expect: 200 }],
    },
    {
      method: "DELETE",
      path: "/orders/{id}",
      name: "Cancel an order",
      group: "Orders",
      about:
        "Works until the barista starts. A paid order gets its money back in 3 to 5 working days.",
      source: "src/routes/orders.ts:131",
      auth: true,
      params: [orderId],
      responses: [
        { status: 204, about: "Cancelled" },
        { status: 409, about: "The barista has started" },
      ],
      cases: [{ name: "Cancel in time", expect: 204 }],
    },
    {
      method: "POST",
      path: "/reviews",
      name: "Send a review with a photo",
      group: "Reviews",
      about: "A person checks the photo before it shows on the café's page.",
      source: "src/routes/reviews.ts:12",
      auth: true,
      body: {
        type: "multipart",
        fields: [
          { name: "orderId", type: "integer", required: true },
          { name: "stars", type: "integer", required: true, about: "1 to 5" },
          { name: "text", type: "string" },
          { name: "photo", type: "file", about: "JPEG or PNG, up to 8 MB" },
        ],
        example: {
          orderId: 1184,
          stars: 5,
          text: "Best buns in Pärnu",
          photo: "@/home/mari/Pictures/bun.jpg",
        },
      },
      responses: [
        {
          status: 202,
          about: "The review waits for a check",
          example: { id: 311, state: "waiting" },
        },
      ],
      cases: [{ name: "Five stars", expect: 202 }],
    },
    {
      method: "PUT",
      path: "/admin/products/{id}/stock",
      name: "Set the stock",
      group: "Back office",
      about: "For the back office only.",
      source: "src/routes/admin/stock.ts:27",
      auth: true,
      params: [
        {
          name: "id",
          in: "path",
          type: "integer",
          required: true,
          example: 31,
        },
      ],
      body: {
        fields: [{ name: "stock", type: "integer", required: true }],
        example: { stock: 24 },
      },
      responses: [{ status: 200, example: { id: 31, stock: 24 } }],
      cases: [{ name: "New buns", expect: 200 }],
    },
    {
      method: "POST",
      path: "/admin/refunds",
      name: "Refund an order",
      group: "Back office",
      about: "Returns the money by hand, also after the 14 days.",
      source: "src/routes/admin/refunds.ts:15",
      auth: true,
      body: {
        fields: [
          { name: "orderId", type: "integer", required: true },
          { name: "reason", type: "string", required: true },
        ],
        example: { orderId: 1184, reason: "Wrong milk" },
      },
      responses: [{ status: 201, example: { id: 57, amount: 940 } }],
      cases: [{ name: "Full refund", expect: 201 }],
    },
  ],
  flows: [
    {
      id: "order-ahead",
      name: "Order ahead",
      about: "From the menu to a paid order that waits on the counter.",
      steps: [
        {
          call: "GET /cafes/{cafe}/menu",
          note: "Read what the café has today",
          params: { cafe: "parnu", lang: "en" },
          expect: 200,
          inside: [{ to: "Cache", does: "Keeps the menu for 30 seconds" }],
        },
        {
          call: "POST /sessions",
          note: "Sign the customer in",
          expect: 201,
          inside: [
            {
              to: "Database",
              does: "Checks the password and counts wrong tries",
            },
          ],
        },
        {
          call: "POST /orders",
          note: "Turn the basket into an order",
          body: { cafe: "parnu", items: [{ productId: 12, count: 2 }] },
          expect: 201,
          inside: [
            { to: "Database", does: "Locks the stock and adds the order" },
            { to: "Queue", does: "Plans the cancel for 15 minutes later" },
          ],
        },
        {
          call: "POST /orders/{id}/payment",
          note: "Send the customer to pay",
          params: { id: "{{orderId}}" },
          expect: 200,
          inside: [{ to: "Montonio", does: "Makes the payment link" }],
        },
        {
          call: "GET /orders/{id}",
          note: "Show the number to call out",
          params: { id: "{{orderId}}" },
          expect: 200,
        },
      ],
    },
    {
      id: "cancel",
      name: "Cancel and get the money back",
      about: "What happens when a customer changes their mind.",
      steps: [
        {
          call: "GET /orders/{id}",
          note: "Look at the status first",
          expect: 200,
        },
        {
          call: "DELETE /orders/{id}",
          note: "Cancel while the barista has not started",
          expect: 204,
          inside: [{ to: "Montonio", does: "Sends the money back" }],
        },
      ],
    },
    {
      id: "late-refund",
      name: "Refund after a complaint",
      about: "For the people who answer complaints.",
      steps: [
        { call: "GET /orders/{id}", note: "Find the order", expect: 200 },
        { call: "POST /admin/refunds", note: "Return the money", expect: 201 },
      ],
    },
  ],
};

// Comes in after the café API is public, so it waits for the owner.
export const loyalty: ApiDocInput = {
  name: "Rannakohvik API",
  endpoints: [
    {
      method: "GET",
      path: "/customers/me/points",
      name: "Read the points",
      group: "Orders",
      about: "One point for each euro. Ten points are a free coffee.",
      source: "src/routes/points.ts:8",
      auth: true,
      responses: [
        { status: 200, example: { points: 7, next: "Free coffee at 10" } },
      ],
      cases: [{ name: "Grete's points", expect: 200 }],
    },
  ],
};

export const bikes: ApiDocInput = {
  name: "Rattaring",
  about: "Bike rental in Tartu: stations, rides and invoices.",
  servers: [{ name: "Live", url: "https://api.rattaring.test/v2", live: true }],
  headers: { "X-Api-Key": "{{apiKey}}" },
  values: [
    {
      name: "apiKey",
      about: "is in the settings of your company account.",
      secret: true,
    },
  ],
  endpoints: [
    {
      method: "GET",
      path: "/stations",
      name: "Find stations",
      group: "Stations",
      about: "The nearest stations first.",
      source: "app/Http/StationController.php:31",
      auth: true,
      params: [
        {
          name: "lat",
          in: "query",
          type: "number",
          required: true,
          example: 58.3806,
        },
        {
          name: "lng",
          in: "query",
          type: "number",
          required: true,
          example: 26.7251,
        },
      ],
      responses: [
        {
          status: 200,
          example: [
            { id: "raekoda", name: "Raekoja plats", bikes: 11, docks: 4 },
          ],
        },
      ],
    },
    {
      method: "POST",
      path: "/rides",
      name: "Start a ride",
      group: "Rides",
      source: "app/Http/RideController.php:54",
      auth: true,
      body: {
        fields: [
          {
            name: "bike",
            type: "string",
            required: true,
            about: "The code on the bike",
          },
        ],
        example: { bike: "TR-0418" },
      },
      responses: [
        {
          status: 201,
          example: {
            id: 90211,
            bike: "TR-0418",
            startedAt: "2026-06-02T17:12:00+03:00",
          },
        },
      ],
      cases: [{ name: "Unlock a bike", expect: 201 }],
    },
  ],
  flows: [],
};
