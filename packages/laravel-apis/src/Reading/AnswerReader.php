<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Response as ResponseFacade;
use Illuminate\Validation\ValidationException;
use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\Node\Identifier;
use PhpParser\Node\Name;
use ReflectionMethod;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

final class AnswerReader
{
    private const MAX_DEPTH = 4;

    public function __construct(private readonly ValueReader $values, private readonly Source $source)
    {
    }

    public function read(Scope $scope): array
    {
        $returned = $this->returns($scope);
        $answers = $returned === [] ? [new AnswerShape(200)] : $returned;

        return [...$answers, ...$this->errors($scope)];
    }

    public function returns(Scope $scope, int $depth = 0): array
    {
        if ($depth > self::MAX_DEPTH) return [];
        if ($scope->function instanceof Expr\ArrowFunction) return $this->answers($scope->function->expr, $scope, $depth);
        $answers = [];
        foreach (Scope::ownNodes($scope->function) as $node) {
            if ($node instanceof Node\Stmt\Return_) array_push($answers, ...($node->expr === null ? [new AnswerShape(200)] : $this->answers($node->expr, $scope, $depth)));
        }

        return $answers;
    }

    public function errors(Scope $scope, int $depth = 0): array
    {
        if ($depth > self::MAX_DEPTH) return [];
        $errors = [];
        foreach (Scope::ownNodes($scope->function) as $node) array_push($errors, ...$this->errorsOf($node, $scope, $depth));
        foreach (Scope::closures($scope->function) as $closure) array_push($errors, ...$this->errors($scope->inside($closure), $depth));

        return $errors;
    }

    private function answers(Expr $expr, Scope $scope, int $depth): array
    {
        if ($expr instanceof Expr\Variable && is_string($expr->name)) {
            $found = $scope->find($expr->name, $expr->getStartFilePos());
            if ($found !== null && $found[0] instanceof Expr && $this->isResponse($this->values->known($found[0], $found[1]))) return $this->answers($found[0], $found[1], $depth);
        }
        if ($expr instanceof Expr\Ternary) return [...$this->answers($expr->if ?? $expr->cond, $scope, $depth), ...$this->answers($expr->else, $scope, $depth)];
        if ($expr instanceof Expr\Match_) return collect($expr->arms)->flatMap(fn ($arm) => $this->answers($arm->body, $scope, $depth))->all();
        if ($expr instanceof Expr\Throw_ || $this->stops($expr)) return [];

        $closure = $this->closureIn($expr);
        if ($closure !== null) return $this->returns($scope->inside($closure), $depth + 1);

        if ($expr instanceof Expr\New_ && $expr->class instanceof Name && is_a($expr->class->toString(), Response::class, true)) {
            return [$this->made($expr->getArgs(), $scope, is_a($expr->class->toString(), JsonResponse::class, true))];
        }
        if ($expr instanceof Expr\FuncCall && $expr->name instanceof Name && $expr->name->getLast() === 'response' && $expr->getArgs() !== []) return [$this->made($expr->getArgs(), $scope, false)];
        if ($expr instanceof Expr\FuncCall && $expr->name instanceof Name && in_array($expr->name->getLast(), ['redirect', 'to_route', 'back'], true)) return [new AnswerShape(302)];
        if ($expr instanceof Expr\StaticCall && $expr->class instanceof Name && $expr->class->toString() === ResponseFacade::class) return $this->factory($expr, $scope);
        if (($expr instanceof Expr\MethodCall || $expr instanceof Expr\NullsafeMethodCall) && $expr->name instanceof Identifier) {
            $found = $this->chained($expr, $scope, $depth);
            if ($found !== null) return $found;
        }
        $known = $this->values->known($expr, $scope);
        if ($known === null) return [new AnswerShape(200, $expr instanceof Expr\ConstFetch ? null : new Shape())];

        return [$this->sent($known)];
    }

    private function chained(Expr\MethodCall|Expr\NullsafeMethodCall $expr, Scope $scope, int $depth): ?array
    {
        $name = $expr->name->toString();
        $args = $expr->getArgs();
        $status = match ($name) {
            'setStatusCode' => Constant::of($args[0]->value ?? null, $scope),
            'response' => Constant::of($args[1]->value ?? null, $scope),
            default => null,
        };
        if (in_array($name, ['setStatusCode', 'header', 'withHeaders', 'cookie', 'withCookie', 'additional', 'setEncodingOptions'], true)
            || ($name === 'response' && $this->values->known($expr->var, $scope) !== null)) {
            $answers = $this->answers($expr->var, $scope, $depth);
            foreach ($answers as $answer) {
                if (is_int($status)) $answer->status = $status;
                if ($name === 'additional' && $answer->shape?->fields !== null && isset($args[0])) {
                    $extra = $this->values->shapeOf($args[0]->value, $scope);
                    $answer->shape = Shape::object([...$answer->shape->fields, ...($extra->fields ?? [])]);
                }
            }

            return $answers;
        }
        if ($expr->var instanceof Expr\FuncCall && $expr->var->name instanceof Name) {
            if ($expr->var->name->getLast() === 'response') return $this->factory($expr, $scope);
            if (in_array($expr->var->name->getLast(), ['redirect', 'back'], true)) return [new AnswerShape(302)];
        }
        if ($expr->var instanceof Expr\Variable && $expr->var->name === 'this') {
            $helper = $this->helper($name, $expr, $scope);
            if ($helper !== null && $this->givesResponse($scope->self->class, $name)) return $this->returns($helper, $depth + 1);
        }

        return null;
    }

    private function factory(Expr\MethodCall|Expr\NullsafeMethodCall|Expr\StaticCall $expr, Scope $scope): array
    {
        $args = $expr->getArgs();

        return match ($expr->name->toString()) {
            'json', 'jsonp' => [$this->made($args, $scope, true)],
            'noContent' => [new AnswerShape($this->status($args[0] ?? null, $scope) ?? 204)],
            'make', 'view' => [$this->made($args, $scope, false)],
            'download', 'file', 'stream', 'streamDownload' => [new AnswerShape(200, about: 'The file.')],
            'redirectTo', 'redirectToRoute' => [new AnswerShape(302)],
            default => [new AnswerShape(200)],
        };
    }

    private function made(array $args, Scope $scope, bool $json): AnswerShape
    {
        $named = collect($args)->keyBy(fn ($arg, int $at) => $arg->name?->toString() ?? ['data', 'status'][$at] ?? $at);
        $data = $named->get('data') ?? $named->get('content');
        $status = $this->status($named->get('status'), $scope) ?? 200;
        if ($data === null || $status === 204) return new AnswerShape($status);
        $known = $this->values->known($data->value, $scope);
        if (!$json && $known?->shape?->type === 'string') return new AnswerShape($status, $known->shape->example === '' ? null : $known->shape);
        $shape = $known === null ? new Shape() : $this->values->data($known);
        $message = $data->value instanceof Expr\Array_ ? collect($data->value->items)->first(fn ($item) => Constant::of($item->key) === 'message') : null;
        $text = $message === null ? null : Constant::text($message->value, $scope);
        if ($text !== null) $shape->describe('message', null, $text, null);

        return new AnswerShape($status, $shape, $status >= 400 ? $text : null);
    }

    private function sent(Known $known): AnswerShape
    {
        $status = $known->created ? 201 : 200;
        $data = $this->values->data($known);
        $item = $known->item;
        $resource = $known->isA(JsonResource::class) ? $known->class : ($item?->isA(JsonResource::class) ? $item->class : null);
        if ($resource !== null) {
            $wrap = $resource::$wrap;
            $paged = $known->pages === null ? [] : Pages::around($known->pages);
            if ($wrap !== null || $paged !== []) $data = isset($data->fields[$wrap ?? 'data']) ? $data : Shape::object([$wrap ?? 'data' => $data, ...$paged]);
            if ($known->inner?->created) $status = 201;
        } elseif ($known->pages !== null) {
            $data = Pages::flat($known->pages, $data);
        }

        return new AnswerShape($status, $data);
    }

    private function errorsOf(Node $node, Scope $scope, int $depth): array
    {
        if ($node instanceof Expr\FuncCall && $node->name instanceof Name) {
            $args = $node->getArgs();
            $first = ['abort' => 0, 'abort_if' => 1, 'abort_unless' => 1][$node->name->getLast()] ?? null;
            if ($first === null) return [];
            $status = $this->status($args[$first] ?? null, $scope);

            return $status === null ? [] : [AnswerShape::error($status, Constant::text($args[$first + 1]->value ?? null, $scope))];
        }
        if ($node instanceof Expr\Throw_) return $this->thrown($node->expr, $scope, $depth);
        if ($node instanceof Expr\StaticCall && $node->class instanceof Name && $node->name instanceof Identifier) {
            if ($node->class->toString() === Gate::class && $node->name->toString() === 'authorize') return [AnswerShape::error(403, 'This action is unauthorized.')];
            if (str_ends_with($node->name->toString(), 'OrFail')) return [AnswerShape::error(404)];

            return in_array($node->class->toString(), ['self', 'static'], true) ? $this->helperErrors($node, $scope, $depth) : [];
        }
        if ($node instanceof Expr\MethodCall && $node->name instanceof Identifier) {
            $name = $node->name->toString();
            if ($node->var instanceof Expr\Variable && $node->var->name === 'this') {
                if (in_array($name, ['authorize', 'authorizeForUser', 'authorizeResource'], true)) return [AnswerShape::error(403, 'This action is unauthorized.')];

                return $this->helperErrors($node, $scope, $depth);
            }
            if (in_array($name, ['findOrFail', 'firstOrFail', 'sole'], true)) return [AnswerShape::error(404)];
        }

        return [];
    }

    private function thrown(Expr $expr, Scope $scope, int $depth): array
    {
        $class = ($expr instanceof Expr\New_ || $expr instanceof Expr\StaticCall) && $expr->class instanceof Name ? $expr->class->toString() : null;
        if ($class === null || !class_exists($class)) return [];
        if (is_a($class, ValidationException::class, true)) return [AnswerShape::error(422)];
        if (is_a($class, AuthorizationException::class, true)) return [AnswerShape::error(403, Constant::text($expr->getArgs()[0]->value ?? null, $scope) ?? 'This action is unauthorized.')];
        if (is_a($class, AuthenticationException::class, true)) return [AnswerShape::error(401, 'Unauthenticated.')];
        if (is_a($class, ModelNotFoundException::class, true)) return [AnswerShape::error(404)];
        if (method_exists($class, 'render')) {
            $function = $this->source->of(new ReflectionMethod($class, 'render'));

            return $function === null ? [] : $this->returns(new Scope($function, Known::of($class)), $depth + 1);
        }
        if (!is_a($class, HttpExceptionInterface::class, true) || !$expr instanceof Expr\New_) return [];
        try {
            $arguments = [];
            foreach ($expr->getArgs() as $at => $arg) $arguments[$arg->name?->toString() ?? $at] = Constant::text($arg->value, $scope);
            $made = new $class(...array_map(fn (?string $value) => is_numeric($value) ? (int) $value : $value, $arguments));

            return [AnswerShape::error($made->getStatusCode(), $made->getMessage() ?: null)];
        } catch (Throwable) {
            return [];
        }
    }

    private function helperErrors(Expr\MethodCall|Expr\StaticCall $call, Scope $scope, int $depth): array
    {
        $helper = $this->helper($call->name->toString(), $call, $scope);

        return $helper === null ? [] : $this->errors($helper, $depth + 1);
    }

    private function helper(string $name, Expr\CallLike $call, Scope $scope): ?Scope
    {
        $class = $scope->self?->class;
        if ($class === null || !method_exists($class, $name)) return null;
        $method = new ReflectionMethod($class, $name);
        $function = Source::isOwn($method) ? $this->source->of($method) : null;

        return $function === null ? null : new Scope($function, $scope->self, $this->values->bind($function, $this->values->argumentsOf($call, $scope)));
    }

    private function givesResponse(string $class, string $method): bool
    {
        $type = TypeText::ofReflection((new ReflectionMethod($class, $method))->getReturnType(), $class);

        return $type === null || $this->isResponse($type);
    }

    private function isResponse(?Known $known): bool
    {
        return $known?->isA(Response::class) ?? false;
    }

    private function closureIn(Expr $expr): Expr\Closure|Expr\ArrowFunction|null
    {
        $wraps = match (true) {
            $expr instanceof Expr\StaticCall && $expr->class instanceof Name && $expr->name instanceof Identifier => in_array($expr->class->toString(), [DB::class, Cache::class], true),
            $expr instanceof Expr\MethodCall && $expr->name instanceof Identifier => in_array($expr->name->toString(), ['transaction', 'block', 'remember', 'rememberForever'], true),
            $expr instanceof Expr\FuncCall && $expr->name instanceof Name => in_array($expr->name->getLast(), ['rescue', 'retry'], true),
            default => false,
        };
        if (!$wraps) return null;
        foreach ($expr->getArgs() as $arg) {
            if ($arg->value instanceof Expr\Closure || $arg->value instanceof Expr\ArrowFunction) return $arg->value;
        }

        return null;
    }

    private function stops(Expr $expr): bool
    {
        return $expr instanceof Expr\FuncCall && $expr->name instanceof Name && $expr->name->getLast() === 'abort';
    }

    private function status(?Node\Arg $arg, Scope $scope): ?int
    {
        $status = Constant::of($arg?->value, $scope);
        if ($status instanceof \BackedEnum) $status = $status->value;

        return is_int($status) && $status >= 100 && $status < 600 ? $status : null;
    }
}
