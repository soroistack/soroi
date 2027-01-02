<?php

namespace Soroi\Apis\Tests\Shop;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Soroi\Apis\Attributes\Endpoint;
use Soroi\Apis\Attributes\Input;

class OrderController
{
    public function index(Request $request)
    {
        $request->validate(['per_page' => ['integer', 'max:50']]);

        return OrderResource::collection(Order::query()->with('lines')->paginate($request->integer('per_page')));
    }

    /**
     * Place an order.
     *
     * The order waits 15 minutes for its payment.
     */
    #[Input('delivery', example: 'locker')]
    public function store(StoreOrderRequest $request): JsonResponse
    {
        $this->refuseWhenClosed();

        return DB::transaction(function () use ($request) {
            $order = Order::create($request->validated());

            return OrderResource::make($order)->response()->setStatusCode(201);
        });
    }

    public function show(Order $order): Order
    {
        return $order;
    }

    public function destroy(Order $order)
    {
        $order->delete();

        return response()->noContent();
    }

    #[Endpoint(hidden: true)]
    public function internal(): array
    {
        return [];
    }

    private function refuseWhenClosed(): void
    {
        $this->refuse(409, 'The shop is closed.');
    }

    private function refuse(int $status, string $message): never
    {
        abort($status, $message);
    }
}
