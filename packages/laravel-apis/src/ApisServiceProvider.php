<?php

declare(strict_types=1);

namespace Soroi\Apis;

use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Laravel\Nova\Nova;
use Soroi\Apis\Console\BuildCommand;
use Soroi\Apis\Console\ClearCommand;
use Soroi\Apis\Http\DocsController;
use Soroi\Apis\Http\OnlyLocal;
use Soroi\Apis\Nova\ApiDocs;

final class ApisServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__ . '/../config/soroi-apis.php', 'soroi-apis');
    }

    public function boot(): void
    {
        $this->loadViewsFrom(__DIR__ . '/../resources/views', 'soroi-apis');

        if ($this->app->runningInConsole()) {
            $this->publishes([__DIR__ . '/../config/soroi-apis.php' => config_path('soroi-apis.php')], 'soroi-apis');
            $this->commands([BuildCommand::class, ClearCommand::class]);
            if (method_exists($this, 'optimizes')) $this->optimizes('apis:build', 'apis:clear', 'soroi-apis');
        }

        if (config('soroi-apis.access') === 'nova') {
            $this->app->booted(function () {
                $this->routes(config('nova.api_middleware', []), config('nova.domain'), Nova::path());
                Nova::serving(fn () => Nova::tools([new ApiDocs()]));
            });
            return;
        }

        $this->routes(match (config('soroi-apis.access')) {
            'everybody' => [],
            'local' => [OnlyLocal::class],
            default => (array) config('soroi-apis.access'),
        });
    }

    private function routes(array $middleware, ?string $domain = null, string $prefix = ''): void
    {
        if ($this->app->routesAreCached()) return;

        Route::domain($domain)
            ->prefix(trim($prefix, '/') . '/' . trim(config('soroi-apis.path'), '/'))
            ->middleware($middleware)
            ->name('soroi-apis.')
            ->group(function () {
                Route::get('/', [DocsController::class, 'page'])->name('page');
                Route::get('apis.json', [DocsController::class, 'doc'])->name('doc');
                Route::get('{asset}', [DocsController::class, 'asset'])->where('asset', 'apis\.(js|css)')->name('asset');
            });
    }
}
