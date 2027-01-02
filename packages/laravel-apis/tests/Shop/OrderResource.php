<?php

namespace Soroi\Apis\Tests\Shop;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Order */
class OrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            /** Changes to paid when the bank confirms. */
            'status' => $this->status,
            'paid_at' => $this->paid_at?->toIso8601String(),
            // private remark
            'total' => $this->total,
            'lines' => $this->whenLoaded('lines', fn () => $this->lines->map(fn (OrderLine $line) => [
                'product' => $line->product,
                'quantity' => $line->quantity,
            ])),
        ];
    }
}
