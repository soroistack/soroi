<?php

declare(strict_types=1);

namespace Soroi\Apis;

use Illuminate\Filesystem\Filesystem;
use Soroi\Apis\Reading\ApiReader;

final class SavedDoc
{
    public function __construct(private readonly Filesystem $files, private readonly ApiReader $reader)
    {
    }

    public function current(): array
    {
        if (app()->environment('local', 'testing')) return $this->reader->read();

        return $this->files->exists($this->path())
            ? json_decode($this->files->get($this->path()), true)
            : $this->build();
    }

    public function build(): array
    {
        $doc = $this->reader->read();
        $this->files->replace($this->path(), json_encode($doc, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION));

        return $doc;
    }

    public function clear(): void
    {
        $this->files->delete($this->path());
    }

    private function path(): string
    {
        return app()->bootstrapPath('cache/soroi-apis.json');
    }
}
