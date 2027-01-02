<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use Illuminate\Support\Str;

final class Example
{
    private const WORDS = [
        'key' => '5f0c6a52-0d5b-4f0e-9a51-6f1f2f6f0a11',
        'email' => 'mari.tamm@example.com',
        'phone' => '+372 5550 1234',
        'first_name' => 'Mari',
        'last_name' => 'Tamm',
        'username' => 'maritamm',
        'company' => 'Tamm Tools OÜ',
        'company_name' => 'Tamm Tools OÜ',
        'contact_name' => 'Mari Tamm',
        'full_name' => 'Mari Tamm',
        'customer_name' => 'Mari Tamm',
        'country_code' => 'EE',
        'country' => 'Estonia',
        'city' => 'Tallinn',
        'postal_code' => '10111',
        'zip' => '10111',
        'address' => 'Pikk 12',
        'currency' => 'EUR',
        'locale' => 'en',
        'language' => 'en',
        'token' => '{token}',
        'password' => '{password}',
        'slug' => 'winter-tyres',
        'url' => 'https://example.com/winter-tyres',
        'link' => 'https://example.com/winter-tyres',
        'path' => 'https://example.com/winter-tyres',
        'image' => 'https://example.com/photo.jpg',
        'title' => 'Winter tyres',
        'description' => 'Set of four, used for one winter.',
        'message' => 'Call before the delivery.',
        'comment' => 'Call before the delivery.',
        'color' => 'green',
        'code' => 'AB-1042',
        'sku' => 'AB-1042',
        'number' => 'AB-1042',
        'reference' => 'PO-1042',
        'uuid' => '5f0c6a52-0d5b-4f0e-9a51-6f1f2f6f0a11',
        'ulid' => '01jgk3v9x8m2f7q4t6w0y5z1ab',
    ];

    public static function of(string $type, string $name, string $parent = '', array $beside = []): mixed
    {
        $name = Str::snake(str_replace('-', '_', $name));
        $name = str_replace('__', '_', $name);

        return match ($type) {
            'integer' => match (true) {
                Str::contains($name, ['count', 'quantity', 'total']) => 4,
                Str::contains($name, 'year') => 2027,
                $name === 'page' => 1,
                in_array($name, ['per_page', 'limit'], true) => 25,
                Str::contains($name, 'percent') => 24,
                default => 118,
            },
            'number' => match (true) {
                Str::contains($name, ['percent', 'rate']) => 24.0,
                Str::contains($name, ['count', 'quantity', 'stock']) => 4,
                default => 42.5,
            },
            'boolean' => true,
            'date' => '2027-01-14',
            'date and time' => '2027-01-14T09:30:00.000000Z',
            'email' => self::WORDS['email'],
            'uuid' => self::WORDS['uuid'],
            'ulid' => self::WORDS['ulid'],
            'url' => self::WORDS['url'],
            'file' => '@photo.jpg',
            'any' => null,
            default => self::word($name, $parent, $beside),
        };
    }

    private static function word(string $name, string $parent, array $beside): string
    {
        if ($name === 'name') {
            $person = preg_match('/user|customer|person|author|contact|owner|member|employee|driver/i', $parent) || array_intersect(['email', 'phone'], $beside) !== [];

            return $person ? 'Mari Tamm' : trim(Str::ucfirst(str_replace('_', ' ', Str::snake(Str::singular($parent)))) . ' name');
        }
        if (Str::endsWith($name, ['_at', '_on', 'date'])) return '2027-01-14';
        foreach (self::WORDS as $part => $example) {
            if ($name === $part || Str::endsWith($name, "_{$part}")) return $example;
        }
        foreach (self::WORDS as $part => $example) {
            if (Str::contains($name, $part)) return $example;
        }

        return Str::ucfirst(str_replace('_', ' ', $name));
    }
}
