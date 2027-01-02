<?php

declare(strict_types=1);

namespace Soroi\Apis\Attributes;

use Attribute;

#[Attribute(Attribute::TARGET_CLASS | Attribute::TARGET_METHOD | Attribute::IS_REPEATABLE)]
final class AnswerField
{
    public function __construct(
        public readonly string $name,
        public readonly ?string $about = null,
        public readonly mixed $example = null,
        public readonly ?string $type = null,
    ) {
    }
}
