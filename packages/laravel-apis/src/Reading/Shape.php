<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use Illuminate\Support\Str;

final class Shape
{
    public ?string $about = null;

    public bool $optional = false;

    public bool $empty = false;

    public function __construct(
        public string $type = 'any',
        public bool $nullable = false,
        public ?array $fields = null,
        public ?Shape $item = null,
        public mixed $example = null,
        public array $options = [],
    ) {
    }

    public static function object(array $fields): self
    {
        return new self('object', fields: $fields);
    }

    public static function list(?self $item): self
    {
        return new self('array', item: $item);
    }

    public function with(self $other): self
    {
        if (in_array($this->type, ['any', 'null'], true)) return $other->orNull($this->type === 'null' || $this->nullable);
        $copy = $this->orNull($other->nullable || $other->type === 'null');
        if ($copy === $this) $copy = clone $this;
        if ($copy->item === null || $copy->item->type === 'any') $copy->item = $other->item ?? $copy->item;
        if ($this->fields === null || $other->fields === null) return $copy;
        $copy->fields = [];
        foreach ([...$this->fields, ...$other->fields] as $name => $field) {
            $mine = $this->fields[$name] ?? null;
            $theirs = $other->fields[$name] ?? null;
            $copy->fields[$name] = $mine !== null && $theirs !== null ? $mine->with($theirs) : $field->maybe();
        }

        return $copy;
    }

    public function orNull(bool $nullable = true): self
    {
        if (!$nullable) return $this;
        $copy = clone $this;
        $copy->nullable = true;

        return $copy;
    }

    public function told(?string $about): self
    {
        if ($about === null) return $this;
        $copy = clone $this;
        $copy->about = $about;

        return $copy;
    }

    public function maybe(): self
    {
        $copy = clone $this;
        $copy->optional = true;

        return $copy;
    }

    public function describe(string $path, ?string $about, mixed $example, ?string $type, ?bool $required = null, ?array $options = null): bool
    {
        if (str_starts_with($path, '[]')) return $this->item?->describe(ltrim(substr($path, 2), '.'), $about, $example, $type, $required, $options) ?? false;
        if ($path === '') {
            $this->about = $about ?? $this->about;
            $this->example = $example ?? $this->example;
            $this->type = $type ?? $this->type;
            $this->options = $options ?? $this->options;
            $this->optional = $required === null ? $this->optional : !$required;

            return true;
        }
        $name = preg_split('/\.|(?=\[\])/', $path, 2)[0];
        if (!isset($this->fields[$name])) return false;

        return $this->fields[$name]->describe(ltrim(substr($path, strlen($name)), '.'), $about, $example, $type, $required, $options);
    }

    public function put(string $path, self $shape): void
    {
        $parts = explode('.', $path);
        $last = array_pop($parts);
        $at = $this;
        foreach ($parts as $part) {
            if ($part === '*') {
                $at->type = 'array';
                $at->item ??= new self('object');
                $at = $at->item;
                continue;
            }
            $at->fields[$part] ??= new self('object');
            $at = $at->fields[$part];
        }
        if ($last === '*') {
            $at->type = 'array';
            $shape->optional = false;
            $at->item = $shape->adopt($at->item);

            return;
        }
        if ($at->type === 'array' && $at->item === null) $at->type = 'object';
        $at->fields[$last] = $shape->adopt($at->fields[$last] ?? null);
    }

    private function adopt(?self $old): self
    {
        $this->fields ??= $old?->fields;
        $this->item ??= $old?->item;

        return $this;
    }

    public function exampleFor(string $name, string $parent = '', array $beside = []): mixed
    {
        if ($this->example !== null) return $this->example;
        if ($this->empty) return null;
        if ($this->fields !== null) {
            $object = [];
            foreach ($this->fields as $key => $field) $object[$key] = $field->exampleFor((string) $key, $name, array_keys($this->fields));

            return $object === [] ? new \stdClass() : $object;
        }
        if ($this->item !== null) {
            $item = $this->item->exampleFor(Str::singular($name), $parent);

            return $item === null ? [] : [$item];
        }
        if ($this->type === 'array') return [];
        if ($this->type === 'object') return new \stdClass();
        if ($this->type === 'null') return null;
        if ($this->options !== []) return $this->options[0];

        return Example::of($this->type, $name, $parent, $beside);
    }

    public function label(): string
    {
        $type = match (true) {
            $this->type === 'array' && $this->item !== null && $this->item->type !== 'any' => "array of {$this->item->type}",
            default => $this->type,
        };

        return $this->nullable && $type !== 'null' ? "{$type} or null" : $type;
    }

    public function rows(string $prefix = ''): array
    {
        if ($this->item !== null) return $this->item->rows("{$prefix}[]");
        $rows = [];
        foreach ($this->fields ?? [] as $key => $field) {
            $name = $prefix === '' ? (string) $key : "{$prefix}.{$key}";
            $rows[] = array_filter([
                'name' => $name,
                'type' => $field->type === 'any' ? null : $field->label(),
                'required' => $field->optional ? null : true,
                'about' => $field->about,
                'options' => $field->options ?: null,
            ], fn (mixed $value) => $value !== null);
            array_push($rows, ...$field->rows($name));
        }

        return $rows;
    }
}
