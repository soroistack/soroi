# Soroi APIs for Python

API docs inside your own FastAPI, Django or Flask app. The package reads your routes, models, serializers, types and errors from your code, and shows the docs on a page of your app. No Soroi account, and nothing leaves your server.

```sh
pip install soroi-apis
```

Add the lines for your framework and open `/docs`. On your computer the page follows the code on every reload.

```python
from soroi_apis.fastapi import add_docs

add_docs(app, name="Shop API")
```

```python
from soroi_apis.flask import add_docs

add_docs(app, name="Shop API")
```

In Django add the page to your `urls.py`:

```python
path("docs/", include("soroi_apis.django.urls")),
```

It needs Python 3.10 or newer. In FastAPI the page takes the place of FastAPI's own `/docs`.

## What it reads

| In your code | In the docs |
| --- | --- |
| Pydantic models, dataclasses, marshmallow schemas, Django forms and REST framework serializers | Inputs, their types, limits and allowed values |
| `request.args`, `request.data`, `request.GET` and `json.loads(request.body)` | Inputs without a schema |
| What you return, Django and SQLAlchemy models | The fields and an example of each answer |
| `abort()`, `HTTPException`, `get_object_or_404()`, your own exceptions and their handlers | The errors, with your own messages |
| Dependencies, decorators, middleware, permissions and authentication classes | Sign-in |
| REST framework filters, pagination and throttles | Inputs, the page around a list, the rate limit |

The package calls no endpoint and no query reaches your database. In Django it makes your serializers and views to ask for their fields and permissions.

## Descriptions

The docstring of a view gives the name and the description. A string under a field, or its `description` or `help_text`, describes that field. `#` comments stay private.

```python
@app.post("/orders")
def create_order(order: OrderIn) -> OrderOut:
    """Place an order.

    The order waits 15 minutes for its payment.
    """
```

Decorators say what the code cannot. Put them right above the function:

```python
from soroi_apis import answer, answer_field, endpoint, input

@endpoint("Place an order", group="Orders")
@input("delivery", "Where the driver brings it.", example="locker")
@answer_field("status", "Changes to paid when the bank confirms.")
@answer(409, "The shop is closed.", {"message": "The shop is closed."})
```

`@endpoint(hidden=True)` leaves a view out.

## Settings

Give them to `add_docs()`. In Django they are the keys of `SOROI_APIS` in your settings.

| Name | What it does |
| --- | --- |
| `name`, `about` | The title and the text under it |
| `path` | The address of the page, `/docs` by default. Django takes it from `urls.py` |
| `access` | `"local"` (default): only in development. `"everybody"`: public. Your own rule: a list of dependencies in FastAPI, a decorator in Flask and Django. `"staff"` in Django: people who can open the admin |
| `routes` | Which routes are in the docs, like `["/api/*", "!/api/internal/*"]` |
| `servers` | The addresses in the examples, like `[{"name": "Live", "url": "https://shop.example.com"}]` |
| `sign_in` | Where people get their key |

Development is `fastapi dev`, `flask run --debug` or `DEBUG = True`. `SOROI_APIS_LOCAL=1` opens the page when you start the app another way.
