<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use Illuminate\Contracts\Database\Eloquent\Castable;
use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Str;
use ReflectionClass;
use ReflectionMethod;
use ReflectionNamedType;
use Throwable;

final class ModelReader
{
    private array $columns = [];

    private array $models = [];

    public function attribute(string $class, string $name, ValueReader $values): ?Known
    {
        $model = $this->model($class);
        if ($model === null) return null;

        if (method_exists($model, 'isTranslatableAttribute') && $model->isTranslatableAttribute($name)) return Known::type('string');

        return $this->documented($class, $name)
            ?? $this->cast($model, $name)
            ?? $this->accessor($class, $name, $values)
            ?? $this->column($model, $name)
            ?? $this->relation($model, $name);
    }

    public function names(string $class): array
    {
        $model = $this->model($class);
        if ($model === null) return [];
        $names = array_keys($this->columns($model)) ?: [
            $model->getKeyName(),
            ...$model->getFillable(),
            ...($model->usesTimestamps() ? [$model->getCreatedAtColumn(), $model->getUpdatedAtColumn()] : []),
        ];
        $names = array_unique([...$names, ...$model->getAppends()]);
        $shown = $model->getVisible() === [] ? $names : array_intersect($names, $model->getVisible());

        return array_values(array_diff($shown, $model->getHidden()));
    }

    public function key(string $class, ?string $field): Shape
    {
        $model = $this->model($class);
        if ($model === null) return new Shape('string');
        $name = $field ?? $model->getRouteKeyName();
        $known = $this->cast($model, $name) ?? $this->column($model, $name);
        if ($known?->shape !== null) {
            $shape = clone $known->shape;
            $shape->nullable = false;

            return $shape;
        }

        return new Shape($name === $model->getKeyName() && $model->getKeyType() === 'int' ? 'integer' : 'string');
    }

    public function relation(Model|string $model, string $name): ?Known
    {
        if (is_string($model)) $model = $this->model($model);
        if ($model === null || !method_exists($model, $name)) return null;
        $method = new ReflectionMethod($model, $name);
        $type = $method->getReturnType();
        $typed = $type instanceof ReflectionNamedType && is_a($type->getName(), Relation::class, true);
        $looksLikeOne = $type === null && $method->getNumberOfRequiredParameters() === 0 && Source::isOwn($method)
            && preg_match('/\$this->(has|belongs|morph)\w+\(/', implode('', array_slice(file($method->getFileName()), $method->getStartLine() - 1, $method->getEndLine() - $method->getStartLine() + 1)));
        if (!$typed && !$looksLikeOne) return null;
        try {
            $relation = Relation::noConstraints(fn () => $model->{$name}());
        } catch (Throwable) {
            return null;
        }
        if (!$relation instanceof Relation) return null;
        $related = Known::of($relation->getRelated()::class);
        $many = collect([HasMany::class, BelongsToMany::class, MorphMany::class, HasManyThrough::class])->contains(fn (string $kind) => $relation instanceof $kind);

        return $many ? Known::many($related) : $related->orNull();
    }

    private function documented(string $class, string $name): ?Known
    {
        for ($at = new ReflectionClass($class); $at !== false && $at->getName() !== Model::class; $at = $at->getParentClass()) {
            $comment = $at->getDocComment();
            if (!$comment || !preg_match('/@property(?:-read)?\s+(.+?)\s+\$' . preg_quote($name, '/') . '\b/', $comment, $match)) continue;
            $known = TypeText::read($match[1], $at);
            if ($known !== null && $known->shape?->type !== 'array') return $known;
        }

        return null;
    }

    private function cast(Model $model, string $name): ?Known
    {
        $isDate = in_array($name, $model->getDates(), true);
        $cast = $model->getCasts()[$name] ?? ($isDate ? 'datetime' : null);
        if ($cast === null) return null;
        $nullable = $this->columns($model)[$name]['nullable'] ?? false;
        $kind = strtolower(explode(':', $cast)[0]);
        $known = match ($kind) {
            'int', 'integer', 'timestamp' => Known::type('integer'),
            'real', 'float', 'double' => Known::type('number'),
            'decimal', 'string', 'encrypted', 'hashed' => Known::type('string'),
            'bool', 'boolean' => Known::type('boolean'),
            'date', 'immutable_date' => str_contains($cast, ':') ? Known::type('string') : Known::of(\Illuminate\Support\Carbon::class),
            'datetime', 'immutable_datetime', 'custom_datetime' => Known::of(\Illuminate\Support\Carbon::class),
            'array', 'json', 'collection', 'encrypted:array' => Known::type('array'),
            'object' => Known::type('object'),
            default => $this->castClass(explode(':', $cast)[0]),
        };

        return $known?->orNull($nullable);
    }

    private function castClass(string $class): ?Known
    {
        if (enum_exists($class)) return Known::shape(TypeText::enum($class));
        if (!class_exists($class)) return null;
        if (is_a($class, CastsAttributes::class, true)) {
            return TypeText::ofReflection((new ReflectionMethod($class, 'get'))->getReturnType(), $class);
        }

        return is_a($class, Castable::class, true) && !str_starts_with($class, 'Illuminate\\') ? Known::of($class) : Known::type('array');
    }

    private function accessor(string $class, string $name, ValueReader $values): ?Known
    {
        $old = 'get' . Str::studly($name) . 'Attribute';
        if (method_exists($class, $old)) return $values->returnOf($class, $old, Known::of($class));
        $new = Str::camel($name);
        if (!method_exists($class, $new)) return null;
        $type = (new ReflectionMethod($class, $new))->getReturnType();
        if (!$type instanceof ReflectionNamedType || $type->getName() !== Attribute::class) return null;

        return $values->accessor($class, $new);
    }

    private function column(Model $model, string $name): ?Known
    {
        $column = $this->columns($model)[$name] ?? null;
        if ($column === null) {
            return $name === $model->getKeyName() ? Known::type($model->getKeyType() === 'int' ? 'integer' : 'string') : null;
        }
        $type = strtolower($column['type_name']);

        return Known::type(match (true) {
            str_starts_with(strtolower($column['type']), 'tinyint(1)'), str_contains($type, 'bool') => 'boolean',
            str_contains($type, 'int'), str_contains($type, 'serial') => 'integer',
            in_array($type, ['float', 'float4', 'float8', 'double', 'real'], true) => 'number',
            in_array($type, ['json', 'jsonb'], true) => 'array',
            $type === 'uuid' => 'uuid',
            default => 'string',
        })->orNull($column['nullable']);
    }

    private function columns(Model $model): array
    {
        return $this->columns[$model::class] ??= (function () use ($model) {
            try {
                return collect($model->getConnection()->getSchemaBuilder()->getColumns($model->getTable()))->keyBy('name')->all();
            } catch (Throwable) {
                return [];
            }
        })();
    }

    private function model(string $class): ?Model
    {
        return $this->models[$class] ??= (function () use ($class) {
            try {
                return new $class();
            } catch (Throwable) {
                return null;
            }
        })();
    }
}
