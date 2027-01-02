<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use PhpParser\Node\Expr;

final class ItemOf
{
    public function __construct(public readonly Expr $list)
    {
    }
}
