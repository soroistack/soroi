<?php

namespace Soroi\Apis\Tests\Shop;

use Closure;
use Illuminate\Http\Request;

class NeedsKey
{
    public function handle(Request $request, Closure $next): mixed
    {
        if ($request->header('X-Shop-Key') !== config('shop.key')) return response()->json(['message' => 'Wrong key'], 401);

        return $next($request);
    }
}
