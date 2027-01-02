import json
from functools import wraps

import pytest
from docs import answer, found, rows
from flask import Flask, abort, jsonify, request
from marshmallow import Schema, ValidationError, fields, validate

from soroi_apis import endpoint
from soroi_apis.flask import add_docs

ROWS = {17: {"id": 17, "email": "real.person@example.org"}}


class Address(Schema):
    city = fields.String(required=True)


class OrderIn(Schema):
    delivery = fields.String(load_default="locker", validate=validate.OneOf(["home", "locker"]))
    """Where the driver brings it."""
    # private: the old app still sends "post"
    address = fields.Nested(Address, required=True)
    quantity = fields.Integer(required=True, validate=validate.Range(min=1, max=20))


class OrderOut(OrderIn):
    id = fields.Integer(dump_only=True)
    card = fields.String(load_only=True)


def key_needed(view):
    @wraps(view)
    def guarded(*args, **kwargs):
        if request.headers.get("X-Shop-Key") != "right":
            return jsonify(message="Wrong or missing key."), 401
        return view(*args, **kwargs)

    return guarded


def find(order_id):
    return ROWS.get(order_id) or abort(404, f"There is no order {order_id}.")


def shop(**settings):
    app = Flask(__name__)

    @app.post("/orders")
    @key_needed
    def create_order():
        """Place an order.

        It waits 15 minutes for its payment.
        """
        order = OrderIn().load(request.get_json())
        return OrderOut().dump(order), 201

    @app.route("/orders/<int:order_id>", methods=["GET", "DELETE"])
    def one_order(order_id):
        find(order_id)
        if request.method == "DELETE":
            return "", 204
        return {"id": order_id, "note": request.args.get("note", "none")}

    @app.post("/recount")
    @endpoint(hidden=True)
    def recount():
        return "", 204

    @app.errorhandler(404)
    def not_found(error):
        return jsonify(message=error.description), error.code

    @app.errorhandler(ValidationError)
    def invalid(error):
        return {"errors": error.messages}, 422

    add_docs(app, name="Shop API", **settings)
    return app.test_client()


@pytest.fixture
def document():
    return shop(access="everybody").get("/docs/apis.json").json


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
    assert answer(order, 422)["example"] == {"errors": {"address": ["Missing data for required field."]}}


def test_tells_methods_of_one_function_apart(document):
    shown, deleted = (found(document, method, "/orders/{order_id}") for method in ("GET", "DELETE"))

    assert [answer["status"] for answer in shown["responses"]] == [200, 404]
    assert [answer["status"] for answer in deleted["responses"]] == [204, 404]
    assert [param["name"] for param in shown["params"]] == ["order_id", "note"]


def test_reads_an_error_from_a_helper_and_its_handler(document):
    assert answer(found(document, "GET", "/orders/{order_id}"), 404)["example"] == {"message": "There is no order {order_id}."}


def test_reads_sign_in(document):
    assert document["headers"] == {"X-Shop-Key": "{{apiKey}}"}
    assert found(document, "POST", "/orders")["auth"] is True
    assert answer(found(document, "POST", "/orders"), 401)["example"] == {"message": "Wrong or missing key."}


def test_keeps_private_things_private(document):
    assert len(document["endpoints"]) == 3
    assert not any(word in json.dumps(document) for word in ("private", "old app", "card", "real.person"))


def test_is_closed_in_production():
    client = shop()

    assert [client.get(path).status_code for path in ("/docs", "/docs/apis.json", "/docs/apis.js")] == [404, 404, 404]
