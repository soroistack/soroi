<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

final class Pages
{
    public static function around(string $kind): array
    {
        $url = fn (bool $nullable = true, string $query = '') => new Shape('url', $nullable, example: "https://example.com/list{$query}");
        $pages = match ($kind) {
            'cursorPaginate' => ['first' => self::nothing(), 'last' => self::nothing(), 'prev' => self::nothing(), 'next' => $url(query: '?cursor=eyJpZCI6MjV9')],
            'simplePaginate' => ['first' => $url(query: '?page=1'), 'last' => self::nothing(), 'prev' => self::nothing(), 'next' => $url(query: '?page=2')],
            default => ['first' => $url(query: '?page=1'), 'last' => $url(query: '?page=4'), 'prev' => self::nothing(), 'next' => $url(query: '?page=2')],
        };
        $meta = match ($kind) {
            'cursorPaginate' => ['path' => $url(false), 'per_page' => self::number(25), 'next_cursor' => new Shape('string', true, example: 'eyJpZCI6MjV9'), 'prev_cursor' => self::nothing('string')],
            'simplePaginate' => ['current_page' => self::number(1), 'from' => self::number(1)->orNull(), 'path' => $url(false), 'per_page' => self::number(25), 'to' => self::number(25)->orNull()],
            default => ['current_page' => self::number(1), 'from' => self::number(1)->orNull(), 'last_page' => self::number(4), 'path' => $url(false), 'per_page' => self::number(25), 'to' => self::number(25)->orNull(), 'total' => self::number(92)],
        };

        return ['links' => Shape::object($pages), 'meta' => Shape::object($meta)];
    }

    public static function flat(string $kind, Shape $data): Shape
    {
        $around = self::around($kind);
        $fields = ['data' => $data, ...$around['meta']->fields];
        $fields['next_page_url'] = $around['links']->fields['next'];
        $fields['prev_page_url'] = $around['links']->fields['prev'];

        return Shape::object($fields);
    }

    private static function nothing(string $type = 'url'): Shape
    {
        $shape = new Shape($type, true);
        $shape->empty = true;

        return $shape;
    }

    private static function number(int $example): Shape
    {
        return new Shape('integer', example: $example);
    }
}
