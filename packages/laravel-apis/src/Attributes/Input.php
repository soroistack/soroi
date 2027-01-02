<?php

declare(strict_types=1);

namespace Soroi\Apis\Attributes;

use Attribute;

#[Attribute(Attribute::TARGET_METHOD | Attribute::IS_REPEATABLE)]
final class Input
{
    public function __construct(
        public readonly string $name,
        public readonly ?string $about = null,
        public readonly mixed $example = null,
        public readonly ?string $type = null,
        public readonly ?bool $required = null,
        public readonly ?array $options = null,
        public readonly ?string $in = null,
    ) {
    }
}
