import json
from typing import Annotated, Literal

import pytest
from docs import answer, found, rows
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field, SecretStr

from soroi_apis import endpoint
from soroi_apis.fastapi import add_docs


class Address(BaseModel):
    city: str


class OrderIn(BaseModel):
    delivery: Literal["home", "locker"] = "locker"
    """Where the driver brings it."""
    # private: the old app still sends "post"
    address: Address
    quantity: int = Field(ge=1, le=20)


class OrderOut(OrderIn):
    id: int
    card: SecretStr


def refuse(order_id: int):
    raise HTTPException(404, f"There is no order {order_id}.")


def shop_key(x_shop_key: Annotated[str | None, Header()] = None):
    if x_shop_key != "right":
        raise HTTPException(401, "Wrong or missing key.")


def shop(**settings):
    app = FastAPI()

    @app.post("/orders", status_code=201, dependencies=[Depends(shop_key)])
    def create_order(order: OrderIn) -> OrderOut:
        """Place an order.

        It waits 15 minutes for its payment.
        """

    @app.get("/orders/{order_id}")
    def get_order(order_id: int) -> OrderOut:
        refuse(order_id)

    @app.post("/recount")
    @endpoint(hidden=True)
    def recount(): ...

    add_docs(app, name="Shop API", **settings)
    return TestClient(app)


@pytest.fixture
def document():
    return shop(access="everybody").get("/docs/apis.json").json()


def test_reads_inputs_and_answers(document):
    order = found(document, "POST", "/orders")

    assert (order["name"], order["about"]) == ("Place an order", "It waits 15 minutes for its payment.")
    assert rows(order["body"]) == {
        "delivery": {"type": "string", "about": "Where the driver brings it. Default: locker.", "options": ["home", "locker"]},
        "address": {"type": "object", "required": True},
        "address.city": {"type": "string", "required": True},
        "quantity": {"type": "integer", "required": True, "about": "Between 1 and 20."},
    }
    assert answer(order, 201)["example"]["address"] == {"city": "Tallinn"}


def test_reads_an_error_from_a_helper(document):
    assert answer(found(document, "GET", "/orders/{order_id}"), 404)["example"] == {"detail": "There is no order {order_id}."}


def test_reads_sign_in(document):
    assert document["headers"] == {"X-Shop-Key": "{{apiKey}}"}
    assert found(document, "POST", "/orders")["auth"] is True
    assert "auth" not in found(document, "GET", "/orders/{order_id}")


def test_keeps_private_things_private(document):
    assert len(document["endpoints"]) == 2
    assert not any(word in json.dumps(document) for word in ("private", "old app", "card"))


def test_is_closed_in_production(monkeypatch):
    monkeypatch.delenv("FASTAPI_ENV", raising=False)
    client = shop()

    assert [client.get(path).status_code for path in ("/docs", "/docs/apis.json", "/docs/apis.js")] == [404, 404, 404]
