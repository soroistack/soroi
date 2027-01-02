<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

final class Known
{
    public function __construct(
        public readonly ?Shape $shape = null,
        public readonly ?string $class = null,
        public readonly ?Known $item = null,
        public readonly ?Known $inner = null,
        public readonly ?string $pages = null,
        public readonly bool $nullable = false,
        public readonly bool $created = false,
        public readonly ?\Closure $call = null,
    ) {
    }

    public static function shape(Shape $shape): self
    {
        return new self(shape: $shape);
    }

    public static function type(string $type): self
    {
        return new self(shape: new Shape($type));
    }

    public static function of(string $class, ?self $inner = null): self
    {
        return new self(class: ltrim($class, '\\'), inner: $inner);
    }

    public static function many(?self $item, ?string $pages = null): self
    {
        return new self(item: $item ?? new self(shape: new Shape()), pages: $pages);
    }

    public static function query(self $item): self
    {
        return new self(class: \Illuminate\Database\Eloquent\Builder::class, item: $item);
    }

    public function isA(string $class): bool
    {
        return $this->class !== null && is_a($this->class, $class, true);
    }

    public function isQuery(): bool
    {
        return $this->class === \Illuminate\Database\Eloquent\Builder::class;
    }

    public function isList(): bool
    {
        return $this->item !== null && !$this->isQuery();
    }

    public function orNull(bool $nullable = true): self
    {
        return $nullable ? $this->with(nullable: true) : $this;
    }

    public function asCreated(): self
    {
        return $this->with(created: true);
    }

    private function with(?bool $nullable = null, ?bool $created = null): self
    {
        return new self($this->shape, $this->class, $this->item, $this->inner, $this->pages, $nullable ?? $this->nullable, $created ?? $this->created, $this->call);
    }
}
