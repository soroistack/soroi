<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use ReflectionClass;
use ReflectionEnum;
use ReflectionNamedType;
use ReflectionType;
use ReflectionUnionType;

final class TypeText
{
    public static function ofReflection(?ReflectionType $type, string $self): ?Known
    {
        if ($type instanceof ReflectionUnionType) {
            foreach ($type->getTypes() as $part) {
                if ($part instanceof ReflectionNamedType && $part->getName() !== 'null') return self::ofReflection($part, $self)?->orNull($type->allowsNull());
            }
        }
        if (!$type instanceof ReflectionNamedType) return null;
        $name = $type->getName();
        if (in_array($name, ['self', 'static'], true)) return Known::of($self)->orNull($type->allowsNull());

        return self::named($name)?->orNull($type->allowsNull());
    }

    public static function ofComment(string|false|null $comment, string $tag, ReflectionClass $class): ?Known
    {
        if (!$comment || !preg_match('/@(?:phpstan-|psalm-)?' . $tag . '\s+(.+?)\s*(?:\*\/|$)/ms', $comment, $match)) return null;
        $text = preg_replace('/\n\s*\*\s?/', ' ', $match[1]);

        return self::read($text, $class);
    }

    public static function read(string $text, ReflectionClass $class): ?Known
    {
        $at = 0;

        return self::union($text, $at, $class);
    }

    private static function union(string $text, int &$at, ReflectionClass $class): ?Known
    {
        $found = null;
        $nullable = false;
        do {
            self::space($text, $at);
            if (($text[$at] ?? '') === '?') {
                $nullable = true;
                $at++;
            }
            $start = $at;
            $part = self::single($text, $at, $class);
            if (trim(substr($text, $start, $at - $start)) === 'null') $nullable = true;
            else $found ??= $part;
            $more = ($text[$at] ?? '') === '|';
            if ($more) $at++;
        } while ($more);

        return $found?->orNull($nullable);
    }

    private static function single(string $text, int &$at, ReflectionClass $class): ?Known
    {
        if (!preg_match('/[\\\\\w-]+/A', $text, $match, 0, $at)) return null;
        $at += strlen($match[0]);
        $name = $match[0];
        $found = null;
        if (($text[$at] ?? '') === '<') {
            $at++;
            $arguments = [];
            do {
                $arguments[] = self::union($text, $at, $class);
                self::space($text, $at);
                $more = ($text[$at] ?? '') === ',';
                if ($more) $at++;
            } while ($more);
            $at++;
            $found = self::holds($name, $class) ? Known::many(end($arguments) ?: null) : self::named($name, $class);
        } elseif (($text[$at] ?? '') === '{') {
            $at++;
            $fields = [];
            while (preg_match('/\s*[\'"]?([\w-]+)[\'"]?(\??)\s*:/A', $text, $key, 0, $at)) {
                $at += strlen($key[0]);
                $value = self::union($text, $at, $class);
                $shape = $value?->shape ?? new Shape();
                if ($value?->item?->shape) $shape = Shape::list($value->item->shape);
                $shape = $shape->orNull($value?->nullable ?? false);
                $fields[$key[1]] = $key[2] === '?' ? $shape->maybe() : $shape;
                self::space($text, $at);
                if (($text[$at] ?? '') !== ',') break;
                $at++;
            }
            self::space($text, $at);
            $at++;
            $found = Known::shape(Shape::object($fields));
        } else {
            $found = self::named($name, $class);
        }
        while (substr($text, $at, 2) === '[]') {
            $at += 2;
            $found = Known::many($found);
        }

        return $found;
    }

    private static function space(string $text, int &$at): void
    {
        $at += strspn($text, " \t\n\r", $at);
    }

    private static function holds(string $name, ReflectionClass $class): bool
    {
        if (in_array($name, ['array', 'list', 'iterable', 'non-empty-list', 'non-empty-array'], true)) return true;
        $full = self::resolve($name, $class);

        return $full !== null && is_a($full, \Illuminate\Support\Enumerable::class, true);
    }

    public static function named(string $name, ?ReflectionClass $class = null): ?Known
    {
        $known = match (strtolower($name)) {
            'int', 'integer', 'positive-int', 'non-negative-int' => Known::type('integer'),
            'float', 'double', 'numeric' => Known::type('number'),
            'string', 'non-empty-string', 'class-string', 'numeric-string' => Known::type('string'),
            'bool', 'boolean', 'true', 'false' => Known::type('boolean'),
            'array', 'iterable', 'list' => Known::type('array'),
            'mixed', 'void', 'never', 'null', 'object', 'callable', 'resource' => null,
            default => false,
        };
        if ($known !== false) return $known;
        $full = $class === null ? $name : self::resolve($name, $class);
        if ($full === null || (!class_exists($full) && !interface_exists($full))) return null;
        if (is_a($full, \Illuminate\Support\Enumerable::class, true)) return Known::many(null);

        return Known::of($full);
    }

    public static function enum(string $enum): Shape
    {
        $backed = (new ReflectionEnum($enum))->getBackingType();
        $values = array_map(fn ($case) => $backed === null ? $case->name : $case->value, $enum::cases());

        return new Shape((string) $backed === 'int' ? 'integer' : 'string', options: $values);
    }

    private static function resolve(string $name, ReflectionClass $class): ?string
    {
        if (in_array($name, ['self', 'static', '$this'], true)) return $class->getName();
        if (str_starts_with($name, '\\')) return ltrim($name, '\\');
        if (class_exists($name) || interface_exists($name)) return $name;
        $file = $class->getFileName();
        $first = explode('\\', $name)[0];
        if ($file && preg_match('/^use\s+([\\\\\w]+\\\\' . preg_quote($first, '/') . '|[\\\\\w]+\s+as\s+' . preg_quote($first, '/') . ')\s*;/m', file_get_contents($file), $match)) {
            return trim(preg_split('/\s+as\s+/', $match[1])[0], '\\') . substr($name, strlen($first));
        }
        $near = $class->getNamespaceName() . '\\' . $name;

        return class_exists($near) || interface_exists($near) || enum_exists($near) ? $near : null;
    }
}
