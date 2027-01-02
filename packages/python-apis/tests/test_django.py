import json

import django
import pytest
from django.conf import settings

settings.configure(
    ALLOWED_HOSTS=["*"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.auth", "django.contrib.contenttypes", "rest_framework"],
    REST_FRAMEWORK={"DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.TokenAuthentication"]},
    ROOT_URLCONF="test_django",
    SOROI_APIS={"name": "Shop API", "access": "everybody"},
)
django.setup()

from django.db import models
from django.http import JsonResponse
from django.test import Client, override_settings
from django.urls import include, path
from docs import answer, found, rows
from rest_framework import permissions, routers, serializers, viewsets
from rest_framework.exceptions import APIException

from soroi_apis import endpoint


class Order(models.Model):
    class Status(models.TextChoices):
        WAITING = "waiting"
        PAID = "paid"

    status = models.CharField(max_length=10, choices=Status, help_text="Changes to paid when the bank confirms.")
    secret_row = models.CharField(max_length=40)

    class Meta:
        app_label = "shop"


class OutOfStock(APIException):
    status_code = 409


class AddressSerializer(serializers.Serializer):
    city = serializers.CharField()


class OrderSerializer(serializers.ModelSerializer):
    delivery = serializers.ChoiceField(choices=["home", "locker"], default="locker")
    """Where the driver brings it."""
    # private: the old app still sends "post"
    address = AddressSerializer()
    quantity = serializers.IntegerField(min_value=1, max_value=20)
    card = serializers.CharField(write_only=True)

    class Meta:
        model = Order
        fields = ["id", "status", "delivery", "address", "quantity", "card"]
        read_only_fields = ["status"]


def check_stock(quantity):
    if quantity > 10:
        raise OutOfStock("Only 10 left.")


class OrderViewSet(viewsets.ModelViewSet):
    queryset = Order.objects.all()
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post"]

    def create(self, request):
        """Place an order.

        It waits 15 minutes for its payment.
        """
        return super().create(request)

    def perform_create(self, serializer):
        check_stock(serializer.validated_data["quantity"])
        serializer.save()


def stock(request):
    if request.method == "POST":
        return JsonResponse({"saved": json.loads(request.body)["count"]}, status=201)
    return JsonResponse({"orders": list(Order.objects.values("id", "status"))})


@endpoint(hidden=True)
def recount(request):
    return JsonResponse({})


router = routers.DefaultRouter()
router.register("orders", OrderViewSet)

urlpatterns = [
    path("api/", include(router.urls)),
    path("api/stock/", stock),
    path("api/recount/", recount),
    path("docs/", include("soroi_apis.django.urls")),
]


@pytest.fixture
def document():
    return Client().get("/docs/apis.json").json()


def test_reads_inputs_and_answers(document):
    order = found(document, "POST", "/api/orders/")

    assert (order["name"], order["about"]) == ("Place an order", "It waits 15 minutes for its payment.")
    assert rows(order["body"]) == {
        "delivery": {"type": "string", "about": "Where the driver brings it. Default: locker.", "options": ["home", "locker"]},
        "address": {"type": "object", "required": True},
        "address.city": {"type": "string", "required": True},
        "quantity": {"type": "integer", "required": True, "about": "Between 1 and 20."},
        "card": {"type": "string", "required": True},
    }
    made = rows(answer(order, 201))
    assert made["status"]["about"] == "Changes to paid when the bank confirms."
    assert "card" not in made


def test_reads_views_without_rest_framework(document):
    assert answer(found(document, "GET", "/api/stock/"), 200)["example"] == {"orders": [{"id": 118, "status": "waiting"}]}
    assert rows(found(document, "POST", "/api/stock/")["body"]) == {"count": {"required": True}}


def test_reads_errors(document):
    order = found(document, "POST", "/api/orders/")

    assert answer(order, 400)["example"] == {"address": ["This field is required."]}
    assert answer(order, 409)["example"] == {"detail": "Only 10 left."}
    assert answer(found(document, "GET", "/api/orders/{pk}/"), 404)["example"] == {"detail": "No Order matches the given query."}


def test_reads_sign_in(document):
    assert document["headers"] == {"Authorization": "Token {{token}}"}
    assert found(document, "GET", "/api/orders/")["auth"] is True
    assert "auth" not in found(document, "GET", "/api/stock/")


def test_keeps_private_things_private(document):
    assert len(document["endpoints"]) == 5
    assert not any(word in json.dumps(document) for word in ("private", "old app", "secret_row"))


@override_settings(SOROI_APIS={})
def test_is_closed_in_production():
    client = Client()

    assert [client.get(f"/docs/{name}").status_code for name in ("", "apis.json", "apis.js")] == [404, 404, 404]
