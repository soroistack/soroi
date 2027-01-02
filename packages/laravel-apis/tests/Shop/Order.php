<?php

namespace Soroi\Apis\Tests\Shop;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Order extends Model
{
    protected $guarded = [];

    protected $hidden = ['secret_note'];

    protected $casts = ['status' => OrderStatus::class, 'paid_at' => 'datetime'];

    public function lines(): HasMany
    {
        return $this->hasMany(OrderLine::class);
    }
}
