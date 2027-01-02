<?php

declare(strict_types=1);

namespace Soroi\Apis\Attributes;

use Attribute;

#[Attribute(Attribute::TARGET_CLASS | Attribute::TARGET_METHOD)]
final class Endpoint
{
    public function __construct(
        public readonly ?string $name = null,
        public readonly ?string $about = null,
        public readonly ?string $group = null,
        public readonly bool $hidden = false,
    ) {
    }
}
