<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use DateTimeInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Http\Resources\Json\ResourceCollection;
use Illuminate\Support\Str;
use JsonSerializable;
use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\Node\FunctionLike;
use PhpParser\Node\Identifier;
use PhpParser\Node\Name;
use PhpParser\Node\Scalar;
use ReflectionClass;
use ReflectionFunction;
use ReflectionMethod;
use ReflectionProperty;
use Soroi\Apis\Attributes\AnswerField;
use Stringable;
use Throwable;

final class ValueReader
{
    private const MAX_DEPTH = 40;

    private const SAME_LIST = ['filter', 'reject', 'values', 'sort', 'sortBy', 'sortByDesc', 'sortDesc', 'unique', 'take', 'skip', 'slice', 'reverse', 'all', 'toArray', 'jsonSerialize', 'collect', 'merge', 'concat', 'push', 'where', 'whereIn', 'whereNotNull', 'whereNull', 'each', 'load', 'loadMissing', 'loadCount', 'getCollection', 'items', 'withQueryString', 'appends', 'toBase', 'lazy', 'tap', 'unless', 'shuffle', 'forPage'];

    private const ONE_OF_LIST = ['first', 'last', 'firstWhere', 'find', 'get', 'pop', 'shift', 'random', 'sole', 'firstOrFail'];

    private const SAME_MODEL = ['fresh', 'load', 'loadMissing', 'loadCount', 'refresh', 'fill', 'forceFill', 'setRelation', 'makeHidden', 'makeVisible', 'append', 'withoutRelations', 'replicate', 'unsetRelation'];

    private int $depth = 0;

    private array $open = [];

    public function __construct(private readonly Source $source, private readonly ModelReader $models)
    {
    }

    public function known(?Expr $expr, Scope $scope): ?Known
    {
        if ($expr === null || $this->depth > self::MAX_DEPTH) return null;
        $this->depth++;
        try {
            return $this->read($expr, $scope);
        } finally {
            $this->depth--;
        }
    }

    public function shapeOf(?Expr $expr, Scope $scope): Shape
    {
        $known = $this->known($expr, $scope);

        return $known === null ? new Shape() : $this->data($known);
    }

    public function data(Known $known): Shape
    {
        return $this->plain($known)->orNull($known->nullable);
    }

    public function returnOf(string $class, string $method, Known $self, array $given = []): ?Known
    {
        $key = "{$class}::{$method}";
        if (isset($this->open[$key]) || !method_exists($class, $method)) return null;
        $reflection = new ReflectionMethod($class, $method);
        $documented = TypeText::ofComment($reflection->getDocComment(), 'return', $reflection->getDeclaringClass());
        $typed = TypeText::ofReflection($reflection->getReturnType(), $class);
        if ($documented?->shape?->fields !== null || $documented?->item?->shape?->type !== 'any' && $documented?->item !== null) return $documented;
        $vague = $typed === null || $typed->shape?->type === 'array' || $typed->isList() || $typed->isA(JsonResource::class);
        if (!$vague || !Source::isOwn($reflection)) return $typed ?? $documented;
        $function = $this->source->of($reflection);
        if ($function === null) return $typed ?? $documented;
        $this->open[$key] = true;
        try {
            return $this->returned(new Scope($function, $self, $given)) ?? $typed ?? $documented;
        } finally {
            unset($this->open[$key]);
        }
    }

    public function accessor(string $class, string $method): ?Known
    {
        $function = $this->source->of(new ReflectionMethod($class, $method));
        if ($function === null) return null;
        $scope = new Scope($function, Known::of($class));
        foreach ($scope->ownNodes($function) as $node) {
            if (!$node instanceof Node\Arg || ($node->name !== null && $node->name->toString() !== 'get')) continue;
            if ($node->value instanceof FunctionLike) return $this->typeOf($node->value->getReturnType()) ?? $this->returned($scope->inside($node->value));
        }

        return null;
    }

    public function returned(Scope $scope): ?Known
    {
        if ($scope->function instanceof Expr\ArrowFunction) return $this->known($scope->function->expr, $scope);
        $found = null;
        $nullable = false;
        foreach (Scope::ownNodes($scope->function) as $node) {
            if (!$node instanceof Node\Stmt\Return_) continue;
            if ($node->expr === null || $this->isNull($node->expr)) $nullable = true;
            else $found = $this->both($found, $this->known($node->expr, $scope));
        }

        return $found?->orNull($nullable);
    }

    private function both(?Known $one, ?Known $other): ?Known
    {
        if ($one?->shape?->fields === null || $other?->shape?->fields === null) return $one ?? $other;

        return Known::shape($one->shape->with($other->shape));
    }

    public function call(Expr $callable, Scope $scope, array $arguments = []): ?Known
    {
        if ($callable instanceof Expr\Closure || $callable instanceof Expr\ArrowFunction) {
            return $this->returned($scope->inside($callable, $this->bind($callable, $arguments)));
        }

        return $this->known($callable, $scope);
    }

    public function bind(FunctionLike $function, array $arguments): array
    {
        $given = [];
        foreach ($function->getParams() as $at => $param) {
            $value = $arguments[$param->var->name] ?? $arguments[$at] ?? null;
            if ($value !== null) $given[$param->var->name] = $value;
        }

        return $given;
    }

    public function argumentsOf(Expr\CallLike $call, Scope $scope): array
    {
        $arguments = [];
        if ($call->isFirstClassCallable()) return [];
        foreach ($call->getArgs() as $at => $arg) $arguments[$arg->name?->toString() ?? $at] = [$arg->value, $scope];

        return $arguments;
    }

    public function resource(string $class, ?Known $inner): Known
    {
        return Known::of($class, $inner?->shape === null ? ($inner ?? $this->guessModel($class)) : $this->guessModel($class));
    }

    private function read(Expr $expr, Scope $scope): ?Known
    {
        return match (true) {
            $expr instanceof Scalar\Int_ => Known::shape(new Shape('integer', example: $expr->value ?: null)),
            $expr instanceof Scalar\Float_ => Known::shape(new Shape('number', example: $expr->value)),
            $expr instanceof Scalar\String_ => Known::shape(new Shape('string', example: $expr->value)),
            $expr instanceof Scalar\InterpolatedString, $expr instanceof Expr\BinaryOp\Concat => Known::type('string'),
            $expr instanceof Expr\Array_ => $this->array($expr, $scope),
            $expr instanceof Expr\Variable => $this->variable($expr, $scope),
            $expr instanceof Expr\Assign => $this->known($expr->expr, $scope),
            $expr instanceof Expr\PropertyFetch => $this->property($expr, $scope),
            $expr instanceof Expr\NullsafePropertyFetch => $this->property($expr, $scope)?->orNull(),
            $expr instanceof Expr\MethodCall => $this->method($expr, $scope),
            $expr instanceof Expr\NullsafeMethodCall => $this->method($expr, $scope)?->orNull(),
            $expr instanceof Expr\StaticCall => $this->static($expr, $scope),
            $expr instanceof Expr\FuncCall => $this->function($expr, $scope),
            $expr instanceof Expr\New_ => $this->new($expr, $scope),
            $expr instanceof Expr\ArrayDimFetch => $this->key($expr, $scope),
            $expr instanceof Expr\ConstFetch => in_array(strtolower($expr->name->toString()), ['true', 'false'], true)
                ? Known::shape(new Shape('boolean', example: strtolower($expr->name->toString()) === 'true'))
                : ($this->isNull($expr) ? Known::type('null') : null),
            $expr instanceof Expr\ClassConstFetch => $this->constant($expr, $scope),
            $expr instanceof Expr\Cast\Int_ => Known::type('integer'),
            $expr instanceof Expr\Cast\Double => Known::type('number'),
            $expr instanceof Expr\Cast\String_ => Known::type('string'),
            $expr instanceof Expr\Cast\Bool_ => Known::type('boolean'),
            $expr instanceof Expr\Cast\Array_, $expr instanceof Expr\Cast\Object_ => $this->known($expr->expr, $scope),
            $expr instanceof Expr\Ternary => $this->either([$expr->if ?? $expr->cond, $expr->else], $scope),
            $expr instanceof Expr\BinaryOp\Coalesce => $this->coalesce($expr, $scope),
            $expr instanceof Expr\Match_ => $this->either(array_map(fn ($arm) => $arm->body, $expr->arms), $scope),
            $expr instanceof Expr\BinaryOp\Plus && $this->known($expr->left, $scope)?->shape?->fields !== null => $this->known($expr->left, $scope),
            $expr instanceof Expr\BinaryOp\Div => Known::type('number'),
            $expr instanceof Expr\BinaryOp\Plus, $expr instanceof Expr\BinaryOp\Minus, $expr instanceof Expr\BinaryOp\Mul, $expr instanceof Expr\BinaryOp\Mod => $this->sum($expr, $scope),
            $expr instanceof Expr\BinaryOp, $expr instanceof Expr\BooleanNot, $expr instanceof Expr\Isset_, $expr instanceof Expr\Empty_, $expr instanceof Expr\Instanceof_ => Known::type('boolean'),
            $expr instanceof Expr\Closure, $expr instanceof Expr\ArrowFunction => $this->call($expr, $scope),
            default => null,
        };
    }

    private function array(Expr\Array_ $expr, Scope $scope): Known
    {
        $fields = [];
        $item = null;
        foreach ($expr->items as $entry) {
            if ($entry->unpack || ($entry->key === null && $this->isMerge($entry->value))) {
                $known = $this->known($entry->value, $scope);
                $part = $known === null ? null : $this->data($known);
                foreach ($part?->fields ?? [] as $name => $field) $fields[$name] = $entry->unpack ? $field : $field->maybe();
                $item ??= $part?->item;
                continue;
            }
            if ($entry->key === null) {
                $item ??= $this->known($entry->value, $scope) ?? Known::shape(new Shape());
                continue;
            }
            $name = Constant::of($entry->key, $scope);
            if ($name === null) return Known::type('object');
            $fields[$name] = $this->field($entry->value, $scope)->told(Source::about($entry));
        }
        if ($fields !== []) return Known::shape(Shape::object($fields));
        if ($item instanceof Shape) return Known::shape(Shape::list($item));

        return $item === null ? Known::type('array') : Known::many($item);
    }

    private function field(Expr $value, Scope $scope): Shape
    {
        $shape = $this->shapeOf($value, $scope);
        if ($value instanceof Expr\MethodCall && $value->name instanceof Identifier && $value->var instanceof Expr\Variable && $value->var->name === 'this'
            && str_starts_with($value->name->toString(), 'when') && count($value->getArgs()) < 3) return $shape->maybe();

        return $shape;
    }

    private function isMerge(Expr $expr): bool
    {
        return $expr instanceof Expr\MethodCall && $expr->name instanceof Identifier && in_array($expr->name->toString(), ['merge', 'mergeWhen', 'mergeUnless'], true);
    }

    private function variable(Expr\Variable $expr, Scope $scope): ?Known
    {
        if (!is_string($expr->name)) return null;
        if ($expr->name === 'this') return $scope->self;
        $at = $expr->getStartFilePos();
        $found = $scope->find($expr->name, $at);
        $known = null;
        if ($found !== null) {
            [$value, $where] = $found;
            $known = match (true) {
                $value instanceof Known => $value,
                $value instanceof ItemOf => $this->known($value->list, $where)?->item,
                default => $this->known($value, $where),
            };
        }
        $known ??= $this->parameter($expr->name, $scope);
        foreach ($scope->keysOf($expr->name, $at) as $key) {
            $value = $this->known($key['value'], $scope);
            if ($key['key'] === null) {
                if ($known?->item === null && $value !== null) $known = Known::many($value);
                continue;
            }
            $name = Constant::of($key['key'], $scope);
            if ($name === null || ($known?->shape?->fields === null && $known?->shape?->type !== 'array')) continue;
            $known = Known::shape(Shape::object([...($known->shape->fields ?? []), $name => $value === null ? new Shape() : $this->data($value)]));
        }

        return $known;
    }

    private function parameter(string $name, Scope $scope): ?Known
    {
        foreach ($scope->function->getParams() as $param) {
            if ($param->var->name === $name) return $this->typeOf($param->type);
        }

        return $scope->outer === null ? null : $this->parameter($name, $scope->outer);
    }

    private function typeOf(?Node $type): ?Known
    {
        return match (true) {
            $type instanceof Node\NullableType => $this->typeOf($type->type)?->orNull(),
            $type instanceof Name, $type instanceof Identifier => TypeText::named($type->toString()),
            $type instanceof Node\UnionType => collect($type->types)->map(fn ($part) => $this->typeOf($part))->filter()->first(),
            default => null,
        };
    }

    private function property(Expr\PropertyFetch|Expr\NullsafePropertyFetch $expr, Scope $scope): ?Known
    {
        if (!$expr->name instanceof Identifier) return null;
        $name = $expr->name->toString();
        $on = $this->known($expr->var, $scope);
        if ($on === null) return null;
        if ($on->shape !== null) {
            if ($name === 'value' && $on->shape->options !== []) return $on;
            $field = $on->shape->fields[$name] ?? null;

            return $field === null ? null : Known::shape($field);
        }

        return $on->class === null ? null : $this->propertyOf($on, $name)?->orNull($on->nullable);
    }

    private function propertyOf(Known $on, string $name): ?Known
    {
        if ($on->isA(JsonResource::class)) {
            if ($name === 'resource') return $on->inner;
            if ($name === 'collection') return Known::many($on->inner);
            if (!property_exists($on->class, $name)) return $on->inner === null ? null : $this->propertyOf($on->inner, $name);
        }
        if ($on->isA(Model::class) && !property_exists($on->class, $name)) return $this->models->attribute($on->class, $name, $this);
        if (enum_exists($on->class)) return $name === 'value' ? Known::shape(TypeText::enum($on->class)) : Known::type('string');
        if (!property_exists($on->class, $name)) return null;
        $property = new ReflectionProperty($on->class, $name);
        $documented = TypeText::ofComment($property->getDocComment(), 'var', $property->getDeclaringClass());

        return $documented ?? TypeText::ofReflection($property->getType(), $on->class) ?? $this->promoted($property);
    }

    private function promoted(ReflectionProperty $property): ?Known
    {
        $constructor = $property->getDeclaringClass()->getConstructor();
        if (!$property->isPromoted() || $constructor === null) return null;

        return TypeText::ofComment(preg_replace('/@param(\s+.+?)\s+\$' . $property->getName() . '\b/', '@promoted$1', (string) $constructor->getDocComment()), 'promoted', $property->getDeclaringClass());
    }

    private function method(Expr\MethodCall|Expr\NullsafeMethodCall $expr, Scope $scope): ?Known
    {
        if (!$expr->name instanceof Identifier || $expr->isFirstClassCallable()) return null;
        $name = $expr->name->toString();
        $args = $expr->getArgs();
        $on = $this->known($expr->var, $scope);
        if ($on === null && isset($args[0]) && in_array($name, ['map', 'through', 'transform'], true)) return Known::many($this->call($args[0]->value, $scope));
        if ($on === null) return $this->guessByName($name);
        if ($on->isA(JsonResource::class) && $expr->var instanceof Expr\Variable && $expr->var->name === 'this') {
            $conditional = $this->conditional($on, $name, $args, $scope);
            if ($conditional !== null) return $conditional;
            if (!method_exists($on->class, $name) && $on->inner !== null) $on = $on->inner;
        }
        if ($on->isQuery()) return $this->query($on->item, $name, $args, $scope);
        if ($on->isList()) return $this->list($on, $name, $args, $scope);
        if ($on->class === null) return $this->guessByName($name);
        if ($on->isA(DateTimeInterface::class)) return $this->date($name, $args) ?? TypeText::ofReflection(method_exists($on->class, $name) ? (new ReflectionMethod($on->class, $name))->getReturnType() : null, $on->class) ?? $on;
        if ($on->isA(Model::class)) {
            if (in_array($name, self::SAME_MODEL, true)) return $on;
            if ($name === 'getTranslations') return Known::shape(Shape::object([app()->getLocale() => new Shape('string', example: Str::headline((string) Constant::of($args[0]->value ?? null, $scope)))]));
            $relation = $this->models->relation($on->class, $name);
            if ($relation !== null) return Known::query($relation->item ?? $relation);
        }
        if (in_array($name, ['validated', 'safe', 'all', 'input', 'only'], true) && $on->isA(\Illuminate\Http\Request::class)) return null;

        return $this->returnOf($on->class, $name, $on, $this->given($on->class, $name, $expr, $scope))?->orNull($on->nullable);
    }

    private function given(string $class, string $method, Expr\CallLike $call, Scope $scope): array
    {
        if (!method_exists($class, $method)) return [];
        $arguments = $this->argumentsOf($call, $scope);
        $given = [];
        foreach ((new ReflectionMethod($class, $method))->getParameters() as $at => $parameter) {
            $value = $arguments[$parameter->getName()] ?? $arguments[$at] ?? null;
            if ($value !== null) $given[$parameter->getName()] = $value;
        }

        return $given;
    }

    private function conditional(Known $on, string $name, array $args, Scope $scope): ?Known
    {
        $value = fn (int $at) => isset($args[$at]) ? $this->call($args[$at]->value, $scope) : null;

        return match ($name) {
            'when', 'unless', 'merge', 'mergeWhen', 'mergeUnless' => $value($name === 'merge' ? 0 : 1),
            'whenNotNull' => $value(0),
            'whenLoaded' => isset($args[1]) ? $value(1) : $this->propertyOf($on, (string) Constant::of($args[0]->value, $scope)),
            'whenHas', 'whenAppended' => isset($args[1]) ? $value(1) : $this->propertyOf($on, (string) Constant::of($args[0]->value, $scope)),
            'whenCounted' => Known::type('integer'),
            'whenAggregated' => Known::type('number'),
            'whenPivotLoaded' => $value(1),
            'whenPivotLoadedAs' => $value(2),
            default => null,
        };
    }

    private function query(Known $item, string $name, array $args, Scope $scope): ?Known
    {
        return match ($name) {
            'get', 'all', 'cursor', 'lazy' => Known::many($item),
            'paginate' => Known::many($item, 'paginate'),
            'simplePaginate' => Known::many($item, 'simplePaginate'),
            'cursorPaginate' => Known::many($item, 'cursorPaginate'),
            'first', 'find', 'firstWhere' => $item->orNull(),
            'firstOrFail', 'findOrFail', 'sole', 'findOrNew', 'firstOrNew', 'make', 'updateOrCreate' => $item,
            'create', 'forceCreate', 'createQuietly', 'save', 'firstOrCreate' => $item->asCreated(),
            'createMany', 'saveMany' => Known::many($item),
            'count' => Known::type('integer'),
            'sum', 'avg', 'average' => Known::type('number'),
            'exists', 'doesntExist' => Known::type('boolean'),
            'pluck' => Known::many($this->itemKey($item, $args, $scope)),
            'value', 'max', 'min' => $this->itemKey($item, $args, $scope)?->orNull(),
            'update', 'delete', 'increment', 'decrement' => Known::type('integer'),
            default => Known::query($item),
        };
    }

    private function list(Known $on, string $name, array $args, Scope $scope): ?Known
    {
        $item = $on->item;
        $mapped = fn () => isset($args[0]) ? $this->call($args[0]->value, $scope, [$item]) : null;

        return match (true) {
            in_array($name, self::SAME_LIST, true) => $on,
            in_array($name, self::ONE_OF_LIST, true) => $item->orNull(!in_array($name, ['sole', 'firstOrFail'], true)),
            in_array($name, ['map', 'through', 'transform'], true) => Known::many($mapped(), $on->pages),
            $name === 'flatMap' => Known::many($mapped()?->item),
            $name === 'mapInto' => Known::many(isset($args[0]) ? Known::of((string) Constant::of($args[0]->value, $scope), $item) : null),
            $name === 'pluck' => Known::many($this->itemKey($item, $args, $scope)),
            in_array($name, ['groupBy', 'keyBy', 'mapWithKeys', 'countBy', 'chunk'], true) => $name === 'chunk' ? Known::many($on) : Known::type('object'),
            in_array($name, ['count', 'total', 'currentPage', 'lastPage', 'perPage'], true) => Known::type('integer'),
            in_array($name, ['sum', 'avg', 'average'], true) => $name === 'sum' ? $this->itemKey($item, $args, $scope) ?? Known::type('number') : Known::type('number'),
            in_array($name, ['max', 'min', 'value'], true) => $this->itemKey($item, $args, $scope)?->orNull(),
            in_array($name, ['isEmpty', 'isNotEmpty', 'contains', 'doesntContain', 'every', 'some', 'has', 'hasMorePages'], true) => Known::type('boolean'),
            in_array($name, ['implode', 'join', 'toJson'], true) => Known::type('string'),
            in_array($name, ['keys', 'flatten'], true) => Known::many(null),
            default => null,
        };
    }

    private function itemKey(Known $item, array $args, Scope $scope): ?Known
    {
        if (!isset($args[0])) return $item;
        if ($args[0]->value instanceof FunctionLike) return $this->call($args[0]->value, $scope, [$item]);
        $key = Constant::of($args[0]->value, $scope);
        if (!is_string($key)) return null;
        foreach (explode('.', $key) as $name) {
            if ($item === null) return null;
            $name = Str::afterLast($name, '.');
            $item = $item->class !== null ? $this->propertyOf($item, $name) : (isset($item->shape?->fields[$name]) ? Known::shape($item->shape->fields[$name]) : null);
        }

        return $item;
    }

    private function static(Expr\StaticCall $expr, Scope $scope): ?Known
    {
        if (!$expr->class instanceof Name || !$expr->name instanceof Identifier || $expr->isFirstClassCallable()) return null;
        $name = $expr->name->toString();
        $args = $expr->getArgs();
        if ($expr->class->toString() === 'parent') {
            return $name === 'toArray' && $scope->self?->inner !== null ? $scope->self->inner : null;
        }
        $class = Constant::className($expr->class, $scope);
        if (is_a($class, JsonResource::class, true)) {
            $inner = isset($args[0]) ? $this->known($args[0]->value, $scope) : null;
            if ($name === 'make') return $this->resource($class, $inner);
            if ($name === 'collection') {
                $item = $inner?->item?->isA($class) ? $inner->item : $this->resource($class, $inner?->item);

                return Known::many($item, $inner?->pages);
            }
        }
        if (is_a($class, Model::class, true) && !(method_exists($class, $name) && Source::isOwn(new ReflectionMethod($class, $name)))) {
            return $name === 'all' ? Known::many(Known::of($class)) : $this->query(Known::of($class), $name, $args, $scope);
        }
        if (is_a($class, \Illuminate\Support\Facades\DB::class, true) && $name === 'transaction' && isset($args[0])) return $this->call($args[0]->value, $scope);
        if (is_a($class, \Illuminate\Support\Facades\Cache::class, true) && str_starts_with($name, 'remember')) return $this->call(end($args)->value, $scope);
        if (is_a($class, DateTimeInterface::class, true)) return Known::of($class);
        if (is_a($class, \BackedEnum::class, true)) return Known::of($class)->orNull($name === 'tryFrom');
        if (is_a($class, \Illuminate\Support\Facades\Facade::class, true)) {
            try {
                $class = $class::getFacadeRoot()::class;
            } catch (Throwable) {
                return null;
            }
        }

        return class_exists($class) ? $this->returnOf($class, $name, Known::of($class), $this->given($class, $name, $expr, $scope)) : null;
    }

    private function function(Expr\FuncCall $expr, Scope $scope): ?Known
    {
        if (!$expr->name instanceof Name || $expr->isFirstClassCallable()) return null;
        $name = strtolower($expr->name->getLast());
        $args = $expr->getArgs();
        $first = fn () => isset($args[0]) ? $this->known($args[0]->value, $scope) : null;
        $special = match ($name) {
            'collect', 'array_values', 'array_filter', 'array_unique', 'array_merge', 'array_reverse', 'array_slice', 'tap', 'value', 'with' => $first(),
            'array_map' => Known::many($this->call($args[0]->value, $scope, [isset($args[1]) ? $this->known($args[1]->value, $scope)?->item : null])),
            'iterator_to_array' => $first(),
            'array_column', 'array_keys' => Known::many(null),
            'now', 'today' => Known::of(\Illuminate\Support\Carbon::class),
            'app', 'resolve' => isset($args[0]) && is_string($class = Constant::of($args[0]->value, $scope)) && class_exists($class) ? Known::of($class) : null,
            'optional' => $first()?->orNull(),
            'abs', 'max', 'min' => $first(),
            'round', 'floor', 'ceil' => Known::type($name === 'round' ? 'number' : 'integer'),
            'route', 'url', 'asset', 'secure_url', 'action' => Known::type('url'),
            '__', 'trans', 'trans_choice', 'e', 'str_replace', 'preg_replace' => Known::type('string'),
            default => false,
        };
        if ($special !== false) return $special;
        $function = $expr->name->toString();
        if (!function_exists($function)) $function = $expr->name->getLast();
        if (!function_exists($function)) return null;

        return TypeText::ofReflection((new ReflectionFunction($function))->getReturnType(), '');
    }

    private function new(Expr\New_ $expr, Scope $scope): ?Known
    {
        if (!$expr->class instanceof Name) return null;
        $class = Constant::className($expr->class, $scope);
        if (!is_a($class, JsonResource::class, true)) return Known::of($class);
        $inner = isset($expr->getArgs()[0]) ? $this->known($expr->getArgs()[0]->value, $scope) : null;
        if (!is_a($class, ResourceCollection::class, true)) return $this->resource($class, $inner);

        return new Known(class: $class, inner: $this->collected($class, $inner), pages: $inner?->pages);
    }

    private function collected(string $class, ?Known $inner): ?Known
    {
        $collects = (new ReflectionClass($class))->getDefaultProperties()['collects'] ?? null;
        $guess = Str::replaceLast('Collection', '', $class);
        $resource = $collects ?? (class_exists($guess) ? $guess : (class_exists("{$guess}Resource") ? "{$guess}Resource" : null));

        return $resource === null ? $inner?->item : $this->resource($resource, $inner?->item);
    }

    private function key(Expr\ArrayDimFetch $expr, Scope $scope): ?Known
    {
        $on = $this->known($expr->var, $scope);
        if ($on === null || $expr->dim === null) return null;
        $name = Constant::of($expr->dim, $scope);
        if ($on->isList()) return $on->item;
        if ($on->isA(Model::class) && is_string($name)) return $this->propertyOf($on, $name);
        $field = is_scalar($name) ? $on->shape?->fields[$name] ?? null : null;

        return $field === null ? null : Known::shape($field);
    }

    private function constant(Expr\ClassConstFetch $expr, Scope $scope): ?Known
    {
        $value = Constant::of($expr, $scope);
        if ($value instanceof \UnitEnum) return Known::of($value::class);

        return match (true) {
            is_string($value) => Known::shape(new Shape('string', example: $value)),
            is_int($value) => Known::shape(new Shape('integer', example: $value)),
            is_float($value) => Known::shape(new Shape('number', example: $value)),
            is_bool($value) => Known::type('boolean'),
            default => null,
        };
    }

    private function either(array $choices, Scope $scope): ?Known
    {
        $found = [];
        $nullable = false;
        foreach ($choices as $choice) {
            if ($this->isNull($choice)) $nullable = true;
            elseif (!$choice instanceof Expr\Throw_) $found[] = $this->known($choice, $scope);
        }
        $found = array_values(array_filter($found));
        $texts = array_map(fn (Known $known) => $known->shape?->type === 'string' ? $known->shape->example : null, $found);
        if (count($texts) > 1 && !in_array(null, $texts, true)) return Known::shape(new Shape('string', options: array_values(array_unique($texts))))->orNull($nullable);

        return ($found[0] ?? null)?->orNull($nullable);
    }

    private function coalesce(Expr\BinaryOp\Coalesce $expr, Scope $scope): ?Known
    {
        $left = $this->known($expr->left, $scope);
        if ($this->isNull($expr->right)) return $left?->orNull();
        $right = $this->known($expr->right, $scope);
        if ($left === null) return $right;

        return new Known($left->shape === null ? null : $this->sure($left->shape), $left->class, $left->item, $left->inner, $left->pages, $right?->nullable ?? false);
    }

    private function sure(Shape $shape): Shape
    {
        $copy = clone $shape;
        $copy->nullable = false;

        return $copy;
    }

    private function sum(Expr\BinaryOp $expr, Scope $scope): Known
    {
        $types = [$this->known($expr->left, $scope)?->shape?->type, $this->known($expr->right, $scope)?->shape?->type];

        return Known::type($types === ['integer', 'integer'] ? 'integer' : 'number');
    }

    private function isNull(Expr $expr): bool
    {
        return $expr instanceof Expr\ConstFetch && strtolower($expr->name->toString()) === 'null';
    }

    private function date(string $name, array $args): ?Known
    {
        return match (true) {
            in_array($name, ['toDateString'], true) => Known::type('date'),
            in_array($name, ['toIso8601String', 'toIso8601ZuluString', 'toISOString', 'toJSON', 'toAtomString', 'toRfc3339String', 'toDateTimeString'], true) => Known::type('date and time'),
            $name === 'format' => $this->formatted(isset($args[0]) ? Constant::of($args[0]->value) : null),
            in_array($name, ['diffForHumans', 'translatedFormat', 'isoFormat', 'toTimeString'], true) => Known::type('string'),
            default => null,
        };
    }

    private function formatted(mixed $format): Known
    {
        if (!is_string($format)) return Known::type('string');

        return Known::shape(new Shape($format === 'Y-m-d' ? 'date' : 'string', example: date($format, 1799919000)));
    }

    private function guessByName(string $name): ?Known
    {
        return match (true) {
            (bool) preg_match('/^(is|has|can)[A-Z]/', $name) => Known::type('boolean'),
            in_array($name, ['toIso8601String', 'toISOString', 'toJSON', 'toAtomString'], true) => Known::type('date and time'),
            $name === 'toDateString' => Known::type('date'),
            $name === 'count' => Known::type('integer'),
            $name === 'sum' => Known::type('number'),
            default => null,
        };
    }

    private function guessModel(string $resource): ?Known
    {
        $comment = (new ReflectionClass($resource))->getDocComment();
        if ($comment && preg_match('/@mixin\s+([\\\\\w]+)/', $comment, $match)) {
            $mixed = TypeText::named($match[1], new ReflectionClass($resource));
            if ($mixed !== null) return $mixed;
        }
        $name = Str::replaceLast('Resource', '', class_basename($resource));
        $class = app()->getNamespace() . "Models\\{$name}";

        return class_exists($class) ? Known::of($class) : null;
    }

    private function told(string $class, Shape $shape): Shape
    {
        foreach ((new ReflectionClass($class))->getAttributes(AnswerField::class) as $attribute) {
            $field = $attribute->newInstance();
            $shape->describe($field->name, $field->about, $field->example, $field->type);
        }

        return $shape;
    }

    private function plain(Known $known): Shape
    {
        if ($known->shape !== null) return $known->shape;
        if ($known->isList()) return Shape::list($this->data($known->item));
        if ($known->class === null) return new Shape();
        $class = $known->class;
        if (enum_exists($class)) return TypeText::enum($class);
        if (is_a($class, DateTimeInterface::class, true)) return new Shape('date and time');
        if (isset($this->open[$class])) return new Shape('object');
        $this->open[$class] = true;
        try {
            return $this->object($known, $class);
        } finally {
            unset($this->open[$class]);
        }
    }

    private function object(Known $known, string $class): Shape
    {
        if (is_a($class, JsonResource::class, true)) {
            if (Source::isOwn(new ReflectionMethod($class, 'toArray'))) {
                $own = $this->returnOf($class, 'toArray', $known);

                return $own === null ? new Shape('object') : $this->told($class, $this->data($own));
            }
            if (is_a($class, ResourceCollection::class, true)) return Shape::list($known->inner === null ? null : $this->data($known->inner));

            return $known->inner === null ? new Shape('object') : $this->data($known->inner);
        }
        if (is_a($class, Model::class, true) && !Source::isOwn(new ReflectionMethod($class, 'toArray'))) {
            $fields = [];
            foreach ($this->models->names($class) as $name) {
                $attribute = $this->models->attribute($class, $name, $this);
                $fields[$name] = $attribute === null ? new Shape() : $this->data($attribute);
            }

            return Shape::object($fields);
        }
        foreach (['jsonSerialize' => JsonSerializable::class, 'toArray' => null] as $method => $type) {
            if (!method_exists($class, $method) || ($type !== null && !is_a($class, $type, true)) || !Source::isOwn(new ReflectionMethod($class, $method))) continue;
            $own = $this->returnOf($class, $method, $known);
            if ($own !== null) return $this->data($own);
        }
        if (is_a($class, Stringable::class, true)) return new Shape('string');
        if (!class_exists($class)) return new Shape('object');
        $fields = [];
        foreach ((new ReflectionClass($class))->getProperties(ReflectionProperty::IS_PUBLIC) as $property) {
            if ($property->isStatic()) continue;
            $value = $this->propertyOf($known, $property->getName());
            $fields[$property->getName()] = $value === null ? new Shape() : $this->data($value);
        }

        return $fields === [] ? new Shape('object') : Shape::object($fields);
    }
}
