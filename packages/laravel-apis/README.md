# Soroi APIs for Laravel

API docs inside your own Laravel or Nova app. The package reads your routes, validation rules, API resources, models and middleware, and shows the docs on a page of your app. No Soroi account, and nothing leaves your server.

```sh
composer require soroi/laravel-apis
```

Open `/docs`. On your computer the page follows the code on every reload.

## What it reads

| In your code | In the docs |
| --- | --- |
| Form requests and `$request->validate()` | Inputs, their types, limits and allowed values |
| API resources, models, casts, enums and columns | The fields and an example of each answer |
| `abort()`, `findOrFail()`, `authorize()` and thrown exceptions | The errors, with your own messages |
| Auth middleware, also your own | Sign-in |
| `throttle` | The rate limit |

Of your code only `rules()`, relations and named rate limiters run. The package calls no endpoint and reads no rows, only column types.

## Descriptions

The comment of a controller method gives the name and the description. A `/** */` comment above a rule or a resource field describes that field. `//` comments stay private.

```php
/**
 * Place an order.
 *
 * The order waits 15 minutes for its payment.
 */
public function store(StoreOrderRequest $request)
```

Attributes say what the code cannot:

```php
use Soroi\Apis\Attributes\{Answer, AnswerField, Endpoint, Input};

#[Endpoint('Place an order', group: 'Orders')]
#[Input('delivery', 'Where the driver brings it.', example: 'locker')]
#[AnswerField('status', 'Changes to paid when the bank confirms.')]
#[Answer(409, 'The shop is closed.', ['message' => 'The shop is closed.'])]
```

`#[Endpoint(hidden: true)]` on a method or a controller leaves it out.

## Settings

`php artisan vendor:publish --tag=soroi-apis` makes `config/soroi-apis.php`.

| Key | What it does |
| --- | --- |
| `name`, `about` | The title and the text under it |
| `path` | The address of the page, `docs` by default |
| `access` | `local` (default): only on your computer. `everybody`: public. `nova`: people who can open Nova. An array: your own middleware |
| `routes` | Which routes are in the docs. `!api/internal/*` leaves some out |
| `servers` | The addresses in the examples |
| `sign_in` | Where people get their key |

## Nova

With `access` set to `nova` the page opens under the Nova address, needs the Nova login and gets a menu link. An app with its own `Nova::mainMenu()` adds the link there:

```php
MenuItem::externalLink('API docs', route('soroi-apis.page'))->openInNewTab(),
```

## Production

`php artisan optimize` saves the docs, or run `php artisan apis:build` in your deploy. Column types need the database at that moment.
