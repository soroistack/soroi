<?php

declare(strict_types=1);

namespace Soroi\Apis\Http;

use Closure;
use Illuminate\Http\Request;

final class OnlyLocal
{
    public function handle(Request $request, Closure $next): mixed
    {
        abort_unless(app()->environment('local', 'testing'), 404);

        return $next($request);
    }
}
