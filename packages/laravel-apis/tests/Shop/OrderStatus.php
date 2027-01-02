<?php

namespace Soroi\Apis\Tests\Shop;

enum OrderStatus: string
{
    case Waiting = 'waiting';
    case Paid = 'paid';
}
