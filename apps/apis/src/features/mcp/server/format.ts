// The format as agents read it. The same as the guide of the Roundtrip desktop app.
export const FORMAT = `The description is JSON. Every field is optional, except the ones marked *.
{
  "name": "Kohvik API", "about": "Menu and orders of a small cafe.",
  "watch": ["src/routes"],
  "servers": [{ "name": "Live", "url": "https://api.kohvik.ee", "live": true }],
  "headers": { "Authorization": "Bearer {{token}}" },
  "values": [{ "name": "token", "about": "Log in fills it", "secret": true }],
  "endpoints": [{
    "method": "POST", "path": "/orders", "name": "Create an order", "group": "Orders",
    "about": "The order waits 15 minutes for its payment.",
    "source": "src/routes/orders.ts:42", "auth": true,
    "params": [{ "name": "notify", "in": "query", "type": "boolean", "about": "Sends an e-mail", "example": "true" }],
    "body": { "type": "json", "fields": [{ "name": "items[].count", "type": "integer", "required": true, "about": "1 to 20" }], "example": { "items": [{ "productId": 3, "count": 2 }] } },
    "responses": [{ "status": 201, "about": "The new order", "fields": [{ "name": "id", "type": "integer", "required": true, "about": "The order number" }], "example": { "id": 118 } }],
    "cases": [{ "name": "Empty order", "body": { "items": [] }, "expect": 422 }],
    "save": { "orderId": "body.id" }
  }],
  "flows": [{
    "id": "checkout", "name": "Buy a coffee", "about": "From the menu to a paid order.",
    "steps": [{ "call": "POST /orders", "note": "The basket becomes an order", "params": {}, "body": {}, "expect": 201, "inside": [{ "to": "Database", "does": "Locks the stock" }] }]
  }],
  "remove": ["GET /old", "old-flow"]
}
- servers: url*. live* on every server with real users.
- headers: sent with every endpoint that has auth. values: names for {{name}} in headers, params and bodies. Never write a real password, token or key anywhere: a save with one is refused.
- endpoints: method* and path* together name an endpoint. Path params are {id}. Saving an endpoint replaces all of it.
- params: name* and in* (path, query or header). options lists the allowed values.
- body: type is json (default), form, multipart or text. Field names are paths: address.city, items[].count.
- responses: status*. Give a real looking example for the answers that matter. fields describe the answer, with names like in body.
- cases: expect* is the status. Inputs worth a try, for the team only.
- flows: id* and name*. A step is a call* to an endpoint. inside tells what the handler does before it answers.
Read the handlers, their validation and their answers in the code. Never guess: leave a field out when the code does not say it. Texts are for a person who sees the API for the first time: short, plain, no code.`;
