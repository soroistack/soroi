<?php

namespace Soroi\Apis\Tests;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Orchestra\Testbench\TestCase;
use PHPUnit\Framework\Attributes\TestWith;
use Soroi\Apis\ApisServiceProvider;
use Soroi\Apis\Reading\ApiReader;
use Soroi\Apis\Tests\Shop\NeedsKey;
use Soroi\Apis\Tests\Shop\OrderController;

final class ApisTest extends TestCase
{
    protected function getPackageProviders($app): array
    {
        return [ApisServiceProvider::class];
    }

    protected function defineRoutes($router): void
    {
        $router->middleware([NeedsKey::class, 'bindings', 'throttle:30,1'])->prefix('api')->group(function () {
            Route::get('orders', [OrderController::class, 'index']);
            Route::post('orders', [OrderController::class, 'store']);
            Route::get('orders/{order}', [OrderController::class, 'show']);
            Route::delete('orders/{order}', [OrderController::class, 'destroy']);
            Route::get('internal', [OrderController::class, 'internal']);
        });
    }

    protected function setUp(): void
    {
        parent::setUp();
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->string('status');
            $table->float('total');
            $table->string('secret_note')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
        });
        Schema::create('order_lines', function (Blueprint $table) {
            $table->id();
            $table->string('product');
            $table->integer('quantity');
        });
    }

    public function test_it_lists_the_endpoints_and_their_sign_in(): void
    {
        $doc = app(ApiReader::class)->read();

        $this->assertSame(['GET /api/orders', 'POST /api/orders', 'GET /api/orders/{order}', 'DELETE /api/orders/{order}'], array_map(fn (array $endpoint) => "{$endpoint['method']} {$endpoint['path']}", $doc['endpoints']));
        $this->assertSame(['X-Shop-Key' => '{{apiKey}}'], $doc['headers']);
        $this->assertSame(['message' => 'Wrong key'], $this->answer('GET /api/orders', 401)['example']);
        $this->assertSame('More than 30 requests in a minute.', $this->answer('GET /api/orders', 429)['about']);
    }

    public function test_it_reads_what_a_call_takes(): void
    {
        $endpoint = $this->endpoint('POST /api/orders');
        $fields = collect($endpoint['body']['fields'])->keyBy('name');

        $this->assertSame('Place an order', $endpoint['name']);
        $this->assertSame('The order waits 15 minutes for its payment.', $endpoint['about']);
        $this->assertSame(['name' => 'lines[].quantity', 'type' => 'integer', 'required' => true, 'about' => 'Between 1 and 20.'], $fields['lines[].quantity']);
        $this->assertSame(['home', 'locker'], $fields['delivery']['options']);
        $this->assertSame('Where the driver brings it.', $fields['delivery']['about']);
        $this->assertArrayHasKey('state', $fields);
        $this->assertSame('locker', $endpoint['body']['example']['delivery']);
        $this->assertSame(['page', 'per_page'], array_column($this->endpoint('GET /api/orders')['params'], 'name'));
        $this->assertSame('integer', $this->endpoint('GET /api/orders/{order}')['params'][0]['type']);
    }

    public function test_it_reads_what_a_call_answers(): void
    {
        $created = collect($this->answer('POST /api/orders', 201)['fields'])->keyBy('name');
        $listed = $this->answer('GET /api/orders', 200)['example'];

        $this->assertSame(['waiting', 'paid'], $created['data.status']['options']);
        $this->assertSame('Changes to paid when the bank confirms.', $created['data.status']['about']);
        $this->assertArrayNotHasKey('about', $created['data.total']);
        $this->assertSame('date and time or null', $created['data.paid_at']['type']);
        $this->assertSame('integer', $created['data.lines[].quantity']['type']);
        $this->assertArrayNotHasKey('required', $created['data.lines']);
        $this->assertSame(['data', 'links', 'meta'], array_keys($listed));
        $this->assertSame(['message' => 'The shop is closed.'], $this->answer('POST /api/orders', 409)['example']);
        $this->assertNotNull($this->answer('GET /api/orders/{order}', 404));
        $this->assertNotNull($this->answer('DELETE /api/orders/{order}', 204));
        $this->assertStringNotContainsString('secret_note', json_encode($this->endpoint('GET /api/orders/{order}')));
        $this->assertStringNotContainsString('private remark', json_encode(app(ApiReader::class)->read()));
    }

    #[TestWith(['local', 200])]
    #[TestWith(['production', 404])]
    public function test_the_page_is_closed_outside_local_until_opened(string $environment, int $status): void
    {
        $this->app->detectEnvironment(fn () => $environment);

        foreach (['/docs', '/docs/apis.json'] as $address) $this->get($address)->assertStatus($status);
    }

    private function endpoint(string $key): array
    {
        return collect(app(ApiReader::class)->read()['endpoints'])->first(fn (array $endpoint) => "{$endpoint['method']} {$endpoint['path']}" === $key);
    }

    private function answer(string $key, int $status): ?array
    {
        return collect($this->endpoint($key)['responses'])->firstWhere('status', $status);
    }
}
