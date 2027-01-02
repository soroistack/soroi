from __future__ import annotations

import ast
import re
from collections.abc import Iterator
from dataclasses import dataclass, field, replace
from functools import partial
from typing import Any

from django.conf import settings
from django.contrib.auth.models import AnonymousUser
from django.core.exceptions import PermissionDenied
from django.core.paginator import Page, Paginator
from django.http import Http404, HttpRequest
from rest_framework import authentication, exceptions, filters, generics, mixins, pagination, permissions, serializers, views
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.settings import api_settings

from soroi_apis.answers import changed, errors, handled, returns
from soroi_apis.django.endpoints import (
    Route,
    django_attribute,
    django_call,
    django_loads,
    endpoint,
    layers_of,
    own_scope,
    problems,
    read_middleware,
)
from soroi_apis.django.fields import field_named, form_field, model_of, value_shape
from soroi_apis.django.serializers import model_of_serializer, serializer_shape
from soroi_apis.document import Call, Endpoint, named_after
from soroi_apis.naming import capital, described, thing_of, words
from soroi_apis.reading import read_code, read_guard, without
from soroi_apis.scope import Known, Place, Reader, Scope, scope_of
from soroi_apis.shape import Answer, Shape, list_of, object_of
from soroi_apis.sign_in import BASIC, SignIn, bearer, session_in, sign_in_read_by
from soroi_apis.source import is_own
from soroi_apis.validation import REFUSED_INPUT
from soroi_apis.values import argument, data, known, status_of, text_of

PLACES = {"query_params": "query", "GET": "query", "data": "json", "POST": "form", "FILES": "files", "headers": "header", "META": "meta", "body": "json"}

MIXINS = {
    "list": mixins.ListModelMixin.list,
    "retrieve": mixins.RetrieveModelMixin.retrieve,
    "create": mixins.CreateModelMixin.create,
    "update": mixins.UpdateModelMixin.update,
    "partial_update": mixins.UpdateModelMixin.partial_update,
    "destroy": mixins.DestroyModelMixin.destroy,
}

HOOKS = {
    "list": ["get_queryset", "filter_queryset"],
    "retrieve": ["get_object", "get_queryset"],
    "create": ["perform_create"],
    "update": ["get_object", "get_queryset", "perform_update"],
    "partial_update": ["get_object", "get_queryset", "perform_update"],
    "destroy": ["get_object", "get_queryset", "perform_destroy"],
}

TOKEN_VIEWS = {
    "TokenObtainPairView": ("Get a token", ["access", "refresh"]),
    "TokenRefreshView": ("Refresh the token", ["access"]),
    "TokenVerifyView": ("Check the token", []),
    "ObtainAuthToken": ("Get a token", ["token"]),
}

THROTTLED = "Request was throttled. Expected available in 42 seconds."

PAGE_NUMBERS = ("number", "count", "num_pages", "per_page")

SEARCH_SIGNS = re.compile(r"^[\^=@$]")


@dataclass
class Action:
    route: Route
    method: str
    name: str
    function: Any
    view: Any
    context: dict[str, Any] = field(default_factory=dict)


def rest_endpoints(route: Route) -> Iterator[Endpoint]:
    cls = route.view.cls
    is_token = cls.__name__ in TOKEN_VIEWS and not is_own(cls)
    if not is_own(cls) and not is_token:
        return
    actions = getattr(route.view, "actions", None) or {method.lower(): method.lower() for method in cls.http_method_names if hasattr(cls, method.lower())}
    for method, name in actions.items():
        if method in ("options", "head") or method not in cls.http_method_names:
            continue
        action = _action(route, method.upper(), name)
        about_class = len(actions) == 1 and not hasattr(route.view, "actions") and is_own(cls) and action.function.__doc__ is None
        found = endpoint(route, method.upper(), action.function, cls, partial(_read, action), True)
        if is_token:
            found.name, found.about = TOKEN_VIEWS[cls.__name__][0], None
        elif not is_own(action.function) or action.function.__doc__ is None:
            usual = action.name in MIXINS or hasattr(cls, action.name) and action.name in views.APIView.http_method_names
            thing = thing_of(cls.__name__)
            found.name = named_after(action.name, thing) if action.name in MIXINS else found.name if usual else capital(words(action.function.__name__))
            found.about = None
        if about_class and cls.__doc__ and not is_token:
            found.name, found.about = described(cls)[0] or found.name, described(cls)[1]
        yield found


def _action(route: Route, method: str, name: str) -> Action:
    cls = route.view.cls
    handler = getattr(cls, name)
    function = layers_of(handler)[-1]
    if function.__module__ == "rest_framework.decorators":
        function = function.__closure__[function.__code__.co_freevars.index("func")].cell_contents
        name = function.__name__
    elif not is_own(function) and issubclass(cls, generics.GenericAPIView):
        has_list = issubclass(cls, mixins.ListModelMixin)
        name = {"get": "list" if has_list else "retrieve", "post": "create", "put": "update", "patch": "partial_update", "delete": "destroy"}.get(name, name)
    view = cls(**getattr(route.view, "initkwargs", {}))
    http = HttpRequest()
    http.method, http.user = method, AnonymousUser()
    view.request, view.args, view.kwargs, view.format_kwarg, view.action = Request(http), (), {}, None, name
    view.request._user, view.request._auth = http.user, None
    return Action(route, method, name, function, view, {"request": view.request, "view": view, "format": None})


def _read(action: Action) -> Call:
    call = Call(path=object_of({name: _parameter(action, name, shape) for name, shape in action.route.parameters.items()}))
    reader = _reader(action)
    read_middleware(call, action.route, action.method, reader)
    _read_sign_in(call, action, reader)
    _read_limits(call, action, reader)
    cls = type(action.view)
    if not is_own(cls):
        return _token_call(call, action, reader)
    if action.name in MIXINS and not is_own(action.function):
        _usual(call, action, reader, action.name)
        return _told_types(call, action)
    owner = None if action.function.__code__.co_varnames[:1] != ("self",) and not hasattr(cls, action.name) else cls
    for layer in layers_of(getattr(cls, action.name, None))[:-1]:
        scope = own_scope(layer, action.route, action.method, owner, reader, Request)
        if scope:
            read_guard(call, without(scope, [action.function]))
    scope = own_scope(action.function, action.route, action.method, owner, reader, Request)
    if scope is None:
        return call
    read_code(call, scope)
    call.answers = [*returns(scope), *errors(scope), *call.answers]
    above = {known(node.func, scope).value for node in scope.nodes if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute)}
    for name, function in MIXINS.items():
        if function in above:
            _usual(call, action, reader, name)
    return _told_types(call, action)


def _told_types(call: Call, action: Action) -> Call:
    if call.body and call.body_type == "json" and not any("JSON" in parser.__name__ for parser in action.view.parser_classes):
        call.body_type = "form"
    return call


def _usual(call: Call, action: Action, reader: Reader, name: str) -> None:
    scopes = [own_scope(getattr(type(action.view), hook, None), action.route, action.method, type(action.view), reader) for hook in HOOKS[name]]
    for scope in filter(None, scopes):
        call.answers.extend(errors(scope))
        if name in ("list", "create"):
            read_code(call, scope)
    if name != "list" and name != "create":
        call.answers.append(reader.raised(_not_found(_model(action))))
    if name == "destroy":
        call.answers.insert(0, Answer(204))
        return
    if name == "list":
        _read_filters(call, action, reader)
    if name in ("create", "update", "partial_update"):
        call.body = call.body or serializer_shape(_serializer(action), False, reader, action.context, partial=name == "partial_update")
        refused = reader.raised(Known(kind=exceptions.ValidationError, attributes={"detail": Known(shape=problems(call.body))}))
        if call.body.fields:
            call.answers.append(replace(refused, about=REFUSED_INPUT))
        call.answers.extend(_own_rules(_serializer(action), reader, refused.status))
    shape = serializer_shape(_serializer(action), True, reader, action.context)
    shape = _paged(action, list_of(shape), reader) if name == "list" else shape
    call.answers.insert(0, Answer(201 if name == "create" else 200, shape))


def _own_rules(cls: type, reader: Reader, status: int) -> Iterator[Answer]:
    for name in dir(cls):
        function = getattr(cls, name) if name.startswith("validate") else None
        scope = scope_of(function, reader) if is_own(function) else None
        for node in scope.nodes if scope else ():
            if isinstance(node, ast.Raise) and isinstance(node.exc, ast.Call) and node.exc.args:
                text = text_of(known(node.exc.args[0], scope))
                if text:
                    yield Answer(status, about=text)


def _serializer(action: Action) -> Any:
    try:
        return action.view.get_serializer_class()
    except Exception:
        return action.view.serializer_class or serializers.Serializer


def _model(action: Action) -> Any:
    queryset = getattr(action.view, "queryset", None)
    return queryset.model if queryset is not None else model_of_serializer(_serializer(action)) if isinstance(action.view, generics.GenericAPIView) else None


def _parameter(action: Action, name: str, shape: Shape) -> Shape:
    view = action.view
    lookup = getattr(view, "lookup_field", None)
    if shape.type != "string" or name not in (lookup, getattr(view, "lookup_url_kwarg", None)):
        return shape
    model = _model(action)
    found = field_named(model, lookup) if model else None
    return replace(value_shape(found), nullable=False, about=None) if found else shape


def _token_call(call: Call, action: Action, reader: Reader) -> Call:
    shape = object_of({name: Shape("string", example="{token}") for name in TOKEN_VIEWS[type(action.view).__name__][1]})
    call.body = serializer_shape(_serializer(action), False, reader, action.context)
    call.sign_in = None
    call.answers = [Answer(200, shape), Answer(400, problems(call.body), REFUSED_INPUT)]
    return call


def _read_limits(call: Call, action: Action, reader: Reader) -> None:
    for throttle in action.view.get_throttles():
        rate = getattr(throttle, "rate", None)
        scope = getattr(action.view, "throttle_scope", None)
        if rate is None and scope and hasattr(throttle, "THROTTLE_RATES") and hasattr(throttle, "scope_attr"):
            rate = throttle.THROTTLE_RATES.get(scope)
        if not rate:
            continue
        count, seconds = throttle.parse_rate(rate)
        period = {1: "a second", 60: "a minute", 3600: "an hour", 86400: "a day"}.get(seconds, f"{seconds} seconds")
        refused = reader.raised(Known(kind=exceptions.Throttled, attributes={"detail": Known(value=THROTTLED)}))
        call.answers.append(replace(refused, about=f"More than {count} requests in {period}."))


def _read_sign_in(call: Call, action: Action, reader: Reader) -> None:
    view = action.view
    own = [found for found in (_needs(permission, action, reader) for permission in view.get_permissions()) if found]
    if not own:
        return
    authenticators = view.get_authenticators()
    ways = [way for way in (_way(authenticator, call, action, reader) for authenticator in authenticators) if way]
    call.sign_in = next((way for way in own if isinstance(way, SignIn)), None) or next((way for way in ways if way.header != "Cookie"), None) or next(iter(ways), None)
    if any(way is True for way in own):
        asks = bool(authenticators) and authenticators[0].authenticate_header(view.request) is not None
        kind = exceptions.NotAuthenticated
        attributes = {"detail": Known(value=str(kind.default_detail)), "status_code": Known(value=401 if asks else 403)}
        call.answers.append(reader.raised(Known(kind=kind, attributes=attributes)))
    for permission in view.get_permissions():
        message = getattr(permission, "message", None)
        if message or is_own(type(permission)) or isinstance(permission, permissions.IsAdminUser):
            detail = str(message or exceptions.PermissionDenied.default_detail)
            call.answers.append(reader.raised(Known(kind=exceptions.PermissionDenied, attributes={"detail": Known(value=detail)})))


def _needs(permission: Any, action: Action, reader: Reader) -> Any:
    if isinstance(permission, permissions.OR):
        both = _needs(permission.op1, action, reader), _needs(permission.op2, action, reader)
        return both[0] if all(both) else None
    if isinstance(permission, permissions.AND):
        return _needs(permission.op1, action, reader) or _needs(permission.op2, action, reader)
    if type(permission).__module__.startswith("rest_framework_api_key"):
        return bearer("Api-Key")
    function = getattr(type(permission), "has_permission", None)
    if function is None or not is_own(function):
        usual = (permissions.IsAuthenticated, permissions.IsAdminUser, permissions.IsAuthenticatedOrReadOnly, permissions.DjangoModelPermissions)
        return isinstance(permission, usual) and not permission.has_permission(action.view.request, action.view)
    scope = own_scope(function, action.route, action.method, type(permission), reader, Request)
    if scope is None:
        return None
    if isinstance(permission, (permissions.IsAuthenticated, permissions.IsAdminUser)):
        return True
    return sign_in_read_by(scope) or any(isinstance(node, ast.Attribute) and ast.unparse(node) in ("request.user", "request.auth") for node in scope.nodes)


def _way(authenticator: Any, call: Call, action: Action, reader: Reader) -> SignIn | None:
    if isinstance(authenticator, authentication.BasicAuthentication):
        return BASIC
    if isinstance(authenticator, authentication.SessionAuthentication):
        return session_in(settings.SESSION_COOKIE_NAME)
    function = type(authenticator).authenticate
    if is_own(function):
        scope = scope_of(function, reader)
        scope = replace(scope, given=dict(zip([part.arg for part in scope.function.args.args], (Known(kind=type(authenticator)), Known(kind=Request)))))
        call.answers.extend(errors(scope))
        return sign_in_read_by(scope)
    if type(authenticator).__module__.startswith("rest_framework_simplejwt"):
        return bearer(settings.SIMPLE_JWT.get("AUTH_HEADER_TYPES", ("Bearer",))[0] if hasattr(settings, "SIMPLE_JWT") else "Bearer")
    return bearer(getattr(authenticator, "keyword", None) or "Bearer")


def _read_filters(call: Call, action: Action, reader: Reader) -> None:
    view = action.view
    for backend in getattr(view, "filter_backends", []):
        if issubclass(backend, filters.SearchFilter) and getattr(view, "search_fields", None):
            among = ", ".join(SEARCH_SIGNS.sub("", name).replace("__", " ").replace("_", " ") for name in view.search_fields)
            call.query.put(backend.search_param, Shape("string", about=f"Searches in {among}.", optional=True))
        elif issubclass(backend, filters.OrderingFilter):
            names = getattr(view, "ordering_fields", None)
            options = [] if names in (None, "__all__") else [sign + (name if isinstance(name, str) else name[0]) for name in names for sign in ("", "-")]
            call.query.put(backend.ordering_param, Shape("string", about="A minus sign turns the order around.", options=options, optional=True))
        elif backend.__module__.startswith("django_filters"):
            _read_filterset(call, action, backend)
        elif is_own(backend):
            scope = own_scope(backend.filter_queryset, action.route, action.method, backend, reader, Request)
            if scope:
                read_code(call, scope)
    _read_page_inputs(call, view)


def _read_filterset(call: Call, action: Action, backend: Any) -> None:
    model = _model(action)
    filterset = backend().get_filterset_class(action.view, model._default_manager.none() if model else None)
    for name, one in (filterset.base_filters if filterset else {}).items():
        suffixes = getattr(one.field.widget, "suffixes", None) or [""]
        for suffix in suffixes:
            shape = form_field(one.field, name)
            shape = replace(shape, type="date" if "Date" in type(one).__name__ and len(suffixes) > 1 else shape.type)
            call.query.put(f"{name}_{suffix}" if suffix else name, shape)


def _read_page_inputs(call: Call, view: Any) -> None:
    paging = getattr(view, "paginator", None)
    if isinstance(paging, pagination.PageNumberPagination) and (paging.page_size or paging.page_size_query_param):
        call.query.put(paging.page_query_param, Shape("integer", example=1, optional=True))
        if paging.page_size_query_param:
            most = f"Up to {paging.max_page_size}." if paging.max_page_size else None
            call.query.put(paging.page_size_query_param, Shape("integer", about=most, example=paging.page_size or 25, optional=True))
    elif isinstance(paging, pagination.LimitOffsetPagination):
        call.query.put(paging.limit_query_param, Shape("integer", example=paging.default_limit or 25, optional=True))
        call.query.put(paging.offset_query_param, Shape("integer", example=0, optional=True))
    elif isinstance(paging, pagination.CursorPagination):
        call.query.put(paging.cursor_query_param, Shape("string", example="cD0yMDI3LTAxLTE0", optional=True))


def _paged(action: Action, rows: Shape, reader: Reader) -> Shape:
    paging = getattr(action.view, "paginator", None)
    if paging is None or isinstance(paging, pagination.PageNumberPagination) and not (paging.page_size or paging.page_size_query_param):
        return rows
    function = type(paging).get_paginated_response
    if is_own(function):
        scope = scope_of(function, reader)
        names = [part.arg for part in scope.function.args.args]
        found = returns(replace(scope, given=dict(zip(names, (Known(kind=type(paging)), Known(shape=rows))))))
        return found[0].shape if found and found[0].shape else rows
    link = Shape("url", nullable=True, example=_page_link(action, 2))
    count = {} if isinstance(paging, pagination.CursorPagination) else {"count": Shape("integer")}
    return object_of({**count, "next": link, "previous": replace(link, example=_page_link(action, 1)), "results": rows})


def _page_link(action: Action, page: int) -> str:
    return f"https://shop.example.com{action.route.path}?page={page}"


def _not_found(model: Any) -> Known:
    text = f"No {model._meta.object_name} matches the given query." if model else str(exceptions.NotFound.default_detail)
    return Known(kind=exceptions.NotFound, attributes={"detail": Known(value=text)})


def _reader(action: Action) -> Reader:
    def serializer_of(on: Known, output: bool) -> Shape:
        given = {part.arg: known(part.value, on.built[1]).value for part in on.built[0].keywords if part.arg} if on.built else {}
        shape = serializer_shape(on.kind, output, reader, action.context, partial=given.get("partial") is True)
        return list_of(shape) if given.get("many") is True else shape

    def attribute(on: Known, name: str) -> Known | None:
        if on.is_a(Request):
            return Known(place=Place(PLACES[name])) if name in PLACES else django_attribute(Known(kind=HttpRequest), name)
        if on.is_a(views.APIView) and name == "request":
            return Known(kind=Request)
        if on.is_a(views.APIView) and name == "kwargs":
            return Known(shape=object_of({each: _parameter(action, each, shape) for each, shape in action.route.parameters.items()}))
        if on.is_a(serializers.BaseSerializer):
            if name == "data":
                return Known(shape=serializer_of(on, True))
            if name == "validated_data":
                return Known(shape=_checked(serializer_of(on, False), serializer_of(on, True)))
            if name == "errors":
                return Known(shape=problems(serializer_of(on, False)))
            if name == "instance":
                return Known(kind=model_of_serializer(on.kind))
        if on.is_a(pagination.BasePagination) and name == "page":
            return Known(kind=Page)
        if on.is_a((Page, Paginator)) and (name in PAGE_NUMBERS or name == "paginator"):
            return Known(kind=int if name in PAGE_NUMBERS else Paginator)
        return django_attribute(on, name)

    def call(expr: ast.Call, func: Known, scope: Scope) -> Known | None:
        name = getattr(func.value, "__name__", "")
        if func.is_class(Response):
            content = argument(expr, scope, 0, "data")
            status = status_of(argument(expr, scope, 1, "status")) or 200
            return Known(kind=Response, answer=Answer(status, data(content).retyped("decimal", "number") if content.is_known and content.value is not None else None))
        if func.value is views.exception_handler:
            return Known(answer=_usual_error(known(expr.args[0], scope)) or Answer(0))
        if func.owner and not is_own(func.value):
            if func.owner.is_a(serializers.BaseSerializer) and name in ("save", "create", "update"):
                return Known(kind=model_of_serializer(func.owner.kind))
            if func.owner.is_a(generics.GenericAPIView):
                return of_view(expr, func, name, scope)
            if func.owner.is_a(pagination.BasePagination) and name in ("get_next_link", "get_previous_link"):
                return Known(shape=Shape("url", example=_page_link(action, 2 if name == "get_next_link" else 1)), nullable=True)
        return django_call(expr, func, scope)

    def of_view(expr: ast.Call, func: Known, name: str, scope: Scope) -> Known | None:
        if name in ("get_serializer", "get_serializer_class"):
            cls = _serializer(action)
            return Known(kind=cls, built=(expr, scope)) if name == "get_serializer" else Known(value=cls)
        if name == "get_object":
            return Known(kind=_model(action))
        if name == "get_queryset":
            return Known(item=Known(kind=_model(action)))
        if name == "get_paginated_response":
            return Known(answer=Answer(200, _paged(action, data(argument(expr, scope, 0, "data")), reader)))
        usual = next((each for each, function in MIXINS.items() if function is func.value), None)
        if usual is None:
            return None
        if usual == "destroy":
            return Known(answer=Answer(204))
        shape = serializer_shape(_serializer(action), True, reader, action.context)
        return Known(answer=Answer(201 if usual == "create" else 200, _paged(action, list_of(shape), reader) if usual == "list" else shape))

    def answer(expr: ast.expr | None, scope: Scope) -> Answer:
        found = known(expr, scope) if expr else Known(value=None)
        return changed(found.answer or Answer(0, data(found)), expr, scope)

    def refused(expr: ast.Call, func: Known, scope: Scope) -> Answer | None:
        name = getattr(func.value, "__name__", "")
        if is_own(func.value):
            return None
        if name == "is_valid" and func.owner and func.owner.is_a(serializers.BaseSerializer):
            always = argument(expr, scope, 9, "raise_exception").value is True
            detail = Known(shape=problems(serializer_of(func.owner, False)))
            refusal = raised(Known(kind=exceptions.ValidationError, attributes={"detail": detail})) if always else None
            return replace(refusal, about=REFUSED_INPUT) if refusal else None
        if name == "get_object" and func.owner and func.owner.is_a(generics.GenericAPIView):
            return raised(_not_found(_model(action)))
        if name in ("get_object_or_404", "get_list_or_404"):
            first = argument(expr, scope, 0)
            model = first.value if isinstance(first.value, type) else model_of(first.item) if first.item else None
            return raised(_not_found(model))
        return None

    def raised(error: Known) -> Answer | None:
        usual = _usual_error(error)
        handler = api_settings.EXCEPTION_HANDLER
        if not is_own(handler) or not isinstance(error.kind, type):
            return usual
        own = handled(handler, error, reader, at=0)
        return own if own and own.status else usual

    def loads(expr: ast.Call, func: Known, scope: Scope) -> Shape | None:
        if func.is_class(serializers.BaseSerializer):
            return serializer_of(Known(kind=func.value, built=(expr, scope)), False)
        if func.owner and func.owner.is_a(generics.GenericAPIView) and getattr(func.value, "__name__", "") == "get_serializer":
            return serializer_of(Known(kind=_serializer(action), built=(expr, scope)), False)
        return django_loads(expr, func, scope)

    reader = Reader(attribute, call, answer, refused, raised, loads)
    return reader


def _checked(given: Shape, shown: Shape) -> Shape:
    if given.item and shown.item:
        return replace(given, item=_checked(given.item, shown.item))
    if given.type == "number" and shown.type == "string":
        return Shape("decimal")
    return replace(shown, fields={name: _checked(shape, (shown.fields or {}).get(name, shape)) for name, shape in given.fields.items()} if given.fields else None)


def _usual_error(error: Known) -> Answer | None:
    args = error.attributes["args"].parts if "args" in error.attributes else ()
    if error.is_a(Http404) or error.is_a(PermissionDenied):
        cls = exceptions.NotFound if error.is_a(Http404) else exceptions.PermissionDenied
        error = Known(kind=cls, attributes={"detail": args[0]} if args else {})
    if not error.is_a(exceptions.APIException):
        return None
    given = {name: value for name, value in error.attributes.items() if value.is_known and value.value is not None}
    status = status_of(given.get("status_code", Known(value=error.kind.status_code)))
    detail = data(given.get("detail") or given.get("default_detail") or Known(value=str(error.kind.default_detail)))
    if error.is_a(exceptions.ValidationError) and detail.type not in ("object", "array"):
        return Answer(status or 400, list_of(detail))
    return Answer(status or 500, detail if detail.type in ("object", "array") else object_of({"detail": detail}))
