<?php

declare(strict_types=1);

namespace Soroi\Apis\Attributes;

use Attribute;

#[Attribute(Attribute::TARGET_METHOD | Attribute::IS_REPEATABLE)]
final class Answer
{
    public function __construct(
        public readonly int $status = 200,
        public readonly ?string $about = null,
        public readonly mixed $example = null,
    ) {
    }
}
