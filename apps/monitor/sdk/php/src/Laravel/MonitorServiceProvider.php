<?php

declare(strict_types=1);

namespace Soroi\Monitor\Laravel;

use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Support\ServiceProvider;
use Throwable;

// Laravel finds this provider by package discovery. Setting SOROI_MONITOR_DSN in .env is the whole setup.
class MonitorServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__ . '/config.php', 'soroi-monitor');
    }

    public function boot(): void
    {
        $this->publishes([__DIR__ . '/config.php' => config_path('soroi-monitor.php')], 'soroi-monitor-config');

        $dsn = config('soroi-monitor.dsn');
        if (!$dsn) {
            return;
        }
        \Soroi\Monitor\init([
            'dsn' => $dsn,
            'release' => config('soroi-monitor.release'),
            'environment' => config('soroi-monitor.environment'),
            // Laravel's exception handler reports errors. Soroi Monitor listens there instead.
            'handlers' => false,
        ]);

        $handler = $this->app->make(ExceptionHandler::class);
        if (method_exists($handler, 'reportable')) {
            // Runs after Laravel's dontReport list, so 404s and validation errors stay out.
            $handler->reportable(function (Throwable $error): void {
                \Soroi\Monitor\captureException($error, $this->context());
            });
        }
    }

    private function context(): array
    {
        $context = [];
        if ($this->app->bound('request') && !$this->app->runningInConsole()) {
            $request = $this->app->make('request');
            $context['request'] = [
                'method' => $request->getMethod(),
                'url' => $request->fullUrl(),
                'headers' => array_map(fn ($values) => implode(', ', $values), $request->headers->all()),
            ];
            $route = $request->route();
            if ($route !== null && method_exists($route, 'uri')) {
                $context['tags'] = ['route' => $request->getMethod() . ' /' . ltrim($route->uri(), '/')];
            }
        }
        try {
            $user = $this->app->bound('auth') ? $this->app->make('auth')->user() : null;
        } catch (Throwable) {
            $user = null;
        }
        if ($user !== null) {
            $context['user'] = array_filter([
                'id' => $user->getAuthIdentifier(),
                'email' => $user->email ?? null,
            ]);
        }
        return $context;
    }
}
