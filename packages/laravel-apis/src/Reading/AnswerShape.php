<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

final class AnswerShape
{
    public function __construct(public int $status, public ?Shape $shape = null, public ?string $about = null)
    {
    }

    public static function error(int $status, ?string $message = null): self
    {
        $shape = $message === null || $message === '' ? null : Shape::object(['message' => new Shape('string', example: $message)]);

        return new self($status, $shape, $message);
    }
}
