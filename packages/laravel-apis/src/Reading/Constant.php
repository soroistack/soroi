<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use BackedEnum;
use Illuminate\Validation\Rule;
use PhpParser\ConstExprEvaluator;
use PhpParser\Node\Expr;
use PhpParser\Node\Identifier;
use PhpParser\Node\InterpolatedStringPart;
use PhpParser\Node\Name;
use PhpParser\Node\Scalar\InterpolatedString;
use RuntimeException;
use Throwable;

final class Constant
{
    public static function of(?Expr $expr, ?Scope $scope = null): mixed
    {
        if ($expr === null) return null;
        try {
            return self::strict($expr, $scope);
        } catch (Throwable) {
            return null;
        }
    }

    public static function text(?Expr $expr, ?Scope $scope = null): ?string
    {
        if ($expr instanceof InterpolatedString) {
            return collect($expr->parts)->map(fn ($part) => $part instanceof InterpolatedStringPart
                ? $part->value
                : self::text($part, $scope) ?? '{' . self::nameOf($part) . '}')->implode('');
        }
        if ($expr instanceof Expr\BinaryOp\Concat) {
            return (self::text($expr->left, $scope) ?? '{' . self::nameOf($expr->left) . '}')
                . (self::text($expr->right, $scope) ?? '{' . self::nameOf($expr->right) . '}');
        }
        if ($expr instanceof Expr\Variable && is_string($expr->name) && $scope !== null) {
            $found = $scope->find($expr->name, $expr->getStartFilePos());
            if ($found !== null && $found[0] instanceof Expr && $found[0] !== $expr) return self::text($found[0], $found[1]);
        }
        if ($expr instanceof Expr\FuncCall && $expr->name instanceof Name && $expr->name->toString() === '__') return self::text($expr->getArgs()[0]->value ?? null, $scope);
        $value = self::of($expr, $scope);

        return is_scalar($value) ? (string) $value : null;
    }

    public static function strict(Expr $expr, ?Scope $scope = null): mixed
    {
        return (new ConstExprEvaluator(fn (Expr $other) => self::other($other, $scope)))->evaluateDirectly($expr);
    }

    private static function other(Expr $expr, ?Scope $scope): mixed
    {
        if ($expr instanceof Expr\ClassConstFetch && $expr->class instanceof Name && $expr->name instanceof Identifier) {
            $class = self::className($expr->class, $scope);

            return $expr->name->toString() === 'class' ? $class : constant("{$class}::{$expr->name}");
        }
        if ($expr instanceof Expr\PropertyFetch && $expr->name instanceof Identifier && $expr->name->toString() === 'value') {
            $case = self::strict($expr->var, $scope);
            if ($case instanceof BackedEnum) return $case->value;
        }
        if ($expr instanceof Expr\Variable && is_string($expr->name) && $scope !== null) {
            $found = $scope->find($expr->name, $expr->getStartFilePos());
            if ($found !== null && $found[0] instanceof Expr && $found[0] !== $expr) return self::strict($found[0], $found[1]);
        }
        if ($expr instanceof Expr\StaticCall && $expr->class instanceof Name && $expr->class->toString() === Rule::class && $expr->name instanceof Identifier) {
            return Rule::{$expr->name->toString()}(...array_map(fn ($arg) => self::strict($arg->value, $scope), $expr->getArgs()));
        }
        if ($expr instanceof Expr\New_ && $expr->class instanceof Name && str_starts_with($expr->class->toString(), 'Illuminate\\Validation\\Rules\\')) {
            return new ($expr->class->toString())(...array_map(fn ($arg) => self::strict($arg->value, $scope), $expr->getArgs()));
        }
        throw new RuntimeException('Only known when the code runs');
    }

    public static function className(Name $name, ?Scope $scope): string
    {
        return in_array(strtolower($name->toString()), ['self', 'static'], true) && $scope?->self?->class
            ? $scope->self->class
            : $name->toString();
    }

    public static function nameOf(Expr $expr): string
    {
        return match (true) {
            $expr instanceof Expr\Variable && is_string($expr->name) => $expr->name,
            ($expr instanceof Expr\PropertyFetch || $expr instanceof Expr\NullsafePropertyFetch) && $expr->name instanceof Identifier => $expr->name->toString(),
            $expr instanceof Expr\ArrayDimFetch && $expr->dim !== null => (string) (self::of($expr->dim) ?? 'value'),
            ($expr instanceof Expr\MethodCall || $expr instanceof Expr\NullsafeMethodCall) => self::nameOf($expr->var),
            default => 'value',
        };
    }
}
