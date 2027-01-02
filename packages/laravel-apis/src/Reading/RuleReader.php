<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Enum;
use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\Node\FunctionLike;
use PhpParser\Node\Identifier;
use PhpParser\Node\Name;
use ReflectionMethod;
use ReflectionProperty;
use Throwable;

final class RuleReader
{
    public function __construct(private readonly Source $source)
    {
    }

    public function read(ReflectionMethod|\ReflectionFunction $action, ?FunctionLike $function, ?Scope $scope, string $method, string $uri): Shape
    {
        $inputs = Shape::object([]);
        foreach ($action->getParameters() as $parameter) {
            $class = $parameter->getType() instanceof \ReflectionNamedType ? $parameter->getType()->getName() : '';
            if (is_a($class, FormRequest::class, true) && method_exists($class, 'rules')) $this->fromRequest($inputs, $class, $method, $uri);
        }
        if ($function === null || $scope === null) return $inputs;
        foreach ($this->source->finder()->find($function->getStmts() ?? [], $this->validates(...)) as $call) {
            foreach ($call->getArgs() as $arg) {
                if (!$arg->value instanceof Expr\Array_) continue;
                $this->fill($inputs, $this->literal($arg->value, $scope), $this->written($arg->value));
                break;
            }
        }

        return $inputs;
    }

    private function fromRequest(Shape $inputs, string $class, string $method, string $uri): void
    {
        $function = $this->source->of(new ReflectionMethod($class, 'rules'));
        $written = $function === null ? null : $this->source->finder()->findFirst($function->getStmts() ?? [], fn (Node $node) => $node instanceof Node\Stmt\Return_ && $node->expr instanceof Expr\Array_)?->expr;
        try {
            $request = $class::createFrom(Request::create($uri, $method));
            $request->setContainer(app());
            $rules = app()->call([$request, 'rules']);
        } catch (Throwable) {
            $rules = $written === null ? [] : $this->literal($written, new Scope($function, Known::of($class)));
        }
        $this->fill($inputs, $rules, $written === null ? [] : $this->written($written));
    }

    private function validates(Node $node): bool
    {
        if ($node instanceof Expr\MethodCall && $node->name instanceof Identifier) return in_array($node->name->toString(), ['validate', 'validateWithBag'], true);

        return $node instanceof Expr\StaticCall && $node->class instanceof Name && $node->class->toString() === Validator::class;
    }

    private function literal(Expr\Array_ $array, Scope $scope): array
    {
        $rules = [];
        foreach ($array->items as $item) {
            $name = Constant::of($item->key, $scope);
            if (!is_string($name)) continue;
            $value = Constant::of($item->value, $scope);
            if ($value === null && $item->value instanceof Expr\Array_) {
                $value = array_values(array_filter(array_map(fn ($rule) => Constant::of($rule->value, $scope), $item->value->items)));
            }
            $rules[$name] = $value ?? Constant::text($item->value, $scope) ?? [];
        }

        return $rules;
    }

    private function written(Expr\Array_ $array): array
    {
        $written = [];
        foreach ($array->items as $item) {
            $name = Constant::of($item->key);
            if (is_string($name)) $written[$name] = ['about' => Source::about($item), 'depends' => Constant::of($item->value) === null];
        }

        return $written;
    }

    private function fill(Shape $inputs, array $rules, array $written): void
    {
        foreach ($rules as $name => $set) {
            $set = is_string($set) ? explode('|', $set) : (is_array($set) ? $set : [$set]);
            $parsed = $this->parse($set);
            $left = array_intersect(['prohibited', 'exclude', 'missing'], array_keys($parsed)) !== [];
            if ($left && !($written[$name]['depends'] ?? false)) continue;
            $shape = $this->shape($parsed, $set, (string) $name);
            $about = $written[$name]['about'] ?? null;
            $shape->about = implode(' ', array_filter([$about, $this->limits($parsed, $shape->type)])) ?: null;
            $inputs->put((string) $name, $shape);
            if (isset($parsed['confirmed'])) $inputs->put(($parsed['confirmed'][0] ?? '') ?: "{$name}_confirmation", clone $shape);
        }
    }

    private function parse(array $set): array
    {
        $parsed = [];
        foreach ($set as $rule) {
            if (is_object($rule) && !$rule instanceof \Stringable) continue;
            if (!is_string($rule) && !is_object($rule)) continue;
            [$key, $rest] = explode(':', (string) $rule, 2) + [1 => null];
            $arguments = $rest === null ? [] : (in_array($key, ['regex', 'not_regex', 'date_format'], true) ? [$rest] : str_getcsv($rest, ',', '"', ''));
            $parsed[strtolower($key)] = $arguments;
        }

        return $parsed;
    }

    private function shape(array $rules, array $set, string $name): Shape
    {
        $has = fn (string ...$keys) => array_intersect($keys, array_keys($rules)) !== [];
        $enum = collect($set)->first(fn (mixed $rule) => $rule instanceof Enum);
        $file = collect($set)->contains(fn (mixed $rule) => $rule instanceof \Illuminate\Validation\Rules\File);
        $shape = match (true) {
            $enum !== null => TypeText::enum((new ReflectionProperty($enum, 'type'))->getValue($enum)),
            $file, $has('file', 'image', 'mimes', 'mimetypes', 'dimensions') => new Shape('file'),
            $has('integer') => new Shape('integer'),
            $has('numeric', 'decimal') => new Shape('number'),
            $has('boolean', 'accepted', 'declined') => new Shape('boolean'),
            $has('array', 'list') => new Shape('array'),
            $has('email') => new Shape('email'),
            $has('uuid') => new Shape('uuid'),
            $has('ulid') => new Shape('ulid'),
            $has('url', 'active_url') => new Shape('url'),
            $has('date_format') => new Shape('date', example: date($rules['date_format'][0], 1799919000)),
            $has('date', 'after', 'before', 'after_or_equal', 'before_or_equal') => new Shape('date'),
            default => new Shape('string'),
        };
        if ($has('in')) $shape->options = array_map(fn (?string $value) => in_array($shape->type, ['integer', 'number'], true) ? $value + 0 : $value, $rules['in']);
        if (in_array($shape->type, ['integer', 'number'], true) && $shape->options === []) {
            $low = $rules['between'][0] ?? $rules['min'][0] ?? null;
            $high = $rules['between'][1] ?? $rules['max'][0] ?? null;
            $example = Example::of($shape->type, $name);
            if ($high !== null) $example = min($example, $high + 0);
            if ($low !== null) $example = max($example, $low + 0);
            $shape->example = $example;
        }
        $shape->nullable = $has('nullable');
        $shape->optional = !$has('required', 'present', 'accepted');

        return $shape;
    }

    private function limits(array $rules, string $type): string
    {
        $unit = match ($type) {
            'integer', 'number' => '',
            'array' => ' items',
            'file' => ' KB',
            default => ' characters',
        };
        $of = fn (string $key, int $at = 0) => $rules[$key][$at] ?? null;
        $named = fn (string $key) => collect($rules[$key])->map(fn (string $name) => $this->field($name))->join(', ', ' or ');
        $notes = [
            $of('between', 1) !== null ? "Between {$of('between')} and {$of('between', 1)}{$unit}." : null,
            $of('min') !== null && $of('max') !== null ? "Between {$of('min')} and {$of('max')}{$unit}." : null,
            $of('min') !== null && $of('max') === null ? "At least {$of('min')}{$unit}." : null,
            $of('max') !== null && $of('min') === null ? "Up to {$of('max')}{$unit}." : null,
            $of('size') !== null ? "Exactly {$of('size')}{$unit}." : null,
            $of('digits') !== null ? "Exactly {$of('digits')} digits." : null,
            $of('date_format') !== null ? 'Written like ' . date($of('date_format'), 1799919000) . '.' : null,
            $of('mimes') !== null ? 'Files of type ' . implode(', ', $rules['mimes']) . '.' : null,
            $of('starts_with') !== null ? 'Starts with ' . implode(' or ', $rules['starts_with']) . '.' : null,
            $of('after') !== null ? "After {$this->field($of('after'))}." : null,
            $of('before') !== null ? "Before {$this->field($of('before'))}." : null,
            $of('required_if', 1) !== null ? "Required when {$this->field($of('required_if'))} is " . implode(' or ', array_slice($rules['required_if'], 1)) . '.' : null,
            $of('required_unless', 1) !== null ? "Required unless {$this->field($of('required_unless'))} is " . implode(' or ', array_slice($rules['required_unless'], 1)) . '.' : null,
            isset($rules['required_with']) ? "Required with {$named('required_with')}." : null,
            isset($rules['required_without']) ? "Required without {$named('required_without')}." : null,
            isset($rules['distinct']) ? 'No duplicates.' : null,
            isset($rules['accepted']) ? 'Must be true.' : null,
        ];

        return implode(' ', array_filter($notes));
    }

    private function field(string $name): string
    {
        return Str::of($name)->replace('.*', '[]')->toString();
    }
}
