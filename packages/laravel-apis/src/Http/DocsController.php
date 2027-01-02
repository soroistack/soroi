<?php

declare(strict_types=1);

namespace Soroi\Apis\Http;

use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Soroi\Apis\SavedDoc;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

final class DocsController
{
    private const PAGE = __DIR__ . '/../../resources/page/';

    private const TYPES = ['apis.js' => 'text/javascript', 'apis.css' => 'text/css'];

    public function page(): View
    {
        return view('soroi-apis::page', [
            'assets' => collect(self::TYPES)->map(fn (string $type, string $asset) => route('soroi-apis.asset', [
                'asset' => $asset,
                'v' => substr(md5_file(self::PAGE . $asset), 0, 12),
            ], absolute: false)),
        ]);
    }

    public function doc(SavedDoc $saved): JsonResponse
    {
        return response()->json($saved->current(), options: JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    }

    public function asset(string $asset): BinaryFileResponse
    {
        return response()->file(self::PAGE . $asset, [
            'Content-Type' => self::TYPES[$asset],
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }
}
