from django.urls import path

from soroi_apis.django import views

app_name = "soroi_apis"

urlpatterns = [
    path("", views.page, name="page"),
    path("apis.json", views.document, name="document"),
    path("apis.js", views.script, name="script"),
    path("apis.css", views.style, name="style"),
]
