<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <title>{{ config('soroi-apis.name') }}</title>
    <link rel="stylesheet" href="{{ $assets['apis.css'] }}">
    <script type="module" src="{{ $assets['apis.js'] }}"></script>
</head>
<body>
    <div id="soroi-apis" data-doc="{{ route('soroi-apis.doc', absolute: false) }}"></div>
</body>
</html>
