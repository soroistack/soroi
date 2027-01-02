<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Auth\Middleware\AuthenticateWithBasicAuth;
use Illuminate\Auth\Middleware\Authorize;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\Route;
use Illuminate\Routing\Router;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\Node\Identifier;
use ReflectionMethod;
use Throwable;

final class SignInReader
{
    public function __construct(private readonly Router $router, private readonly Source $source, private readonly AnswerReader $answers)
    {
    }

    public function read(Route $route): array
    {
        $header = null;
        $answers = [];
        foreach ($this->router->gatherRouteMiddleware($route) as $middleware) {
            if (!is_string($middleware)) continue;
            [$class, $arguments] = [Str::before($middleware, ':'), Str::contains($middleware, ':') ? explode(',', Str::after($middleware, ':')) : []];
            if (is_a($class, AuthenticateWithBasicAuth::class, true)) $header ??= ['Authorization', 'Basic {{credentials}}', 'credentials'];
            elseif (is_a($class, Authenticate::class, true)) $header ??= $this->guard($arguments);
            elseif (is_a($class, Authorize::class, true)) $answers[] = AnswerShape::error(403, 'This action is unauthorized.');
            elseif (is_a($class, ThrottleRequests::class, true)) $answers[] = new AnswerShape(429, about: $this->limit($arguments));
            elseif (method_exists($class, 'handle') && Source::isOwn(new ReflectionMethod($class, 'handle'))) {
                [$own, $refusals] = $this->own($class);
                $header ??= $own;
                array_push($answers, ...$refusals);
            }
        }
        if ($header !== null && !collect($answers)->contains(fn (AnswerShape $answer) => $answer->status === 401)) $answers[] = AnswerShape::error(401, 'Unauthenticated.');

        return [$header, $answers];
    }

    private function guard(array $guards): array
    {
        $guard = $guards[0] ?? config('auth.defaults.guard');
        if (config("auth.guards.{$guard}.driver") === 'session') return ['Cookie', '{{session}}', 'session'];

        return ['Authorization', 'Bearer {{token}}', 'token'];
    }

    private function own(string $class): array
    {
        $function = $this->source->of(new ReflectionMethod($class, 'handle'));
        if ($function === null) return [null, []];
        $scope = new Scope($function, Known::of($class));
        $refusals = collect([...$this->answers->returns($scope), ...$this->answers->errors($scope)])->filter(fn (AnswerShape $answer) => $answer->status >= 400)->values()->all();
        if (!collect($refusals)->contains(fn (AnswerShape $answer) => in_array($answer->status, [401, 403], true))) return [null, $refusals];
        $calls = $this->source->finder()->find($function->getStmts() ?? [], fn (Node $node) => $node instanceof Expr\MethodCall && $node->name instanceof Identifier);
        foreach ($calls as $call) {
            if ($call->name->toString() === 'bearerToken') return [['Authorization', 'Bearer {{token}}', 'token'], $refusals];
            if ($call->name->toString() !== 'header' || !isset($call->getArgs()[0]) || $this->source->finder()->findFirst([$call->var], fn (Node $node) => $node instanceof Expr\Variable && $node->name === $function->getParams()[0]->var->name) === null) continue;
            $name = Constant::of($call->getArgs()[0]->value, $scope);
            if (is_string($name) && preg_match('/key|token|auth|secret|signature/i', $name)) return [[$name, strtolower($name) === 'authorization' ? 'Bearer {{token}}' : '{{apiKey}}', strtolower($name) === 'authorization' ? 'token' : 'apiKey'], $refusals];
        }

        return [null, $refusals];
    }

    private function limit(array $arguments): string
    {
        $most = $arguments[0] ?? '60';
        $minutes = (int) ($arguments[1] ?? 1);
        if (!is_numeric($most)) {
            try {
                $limit = collect([RateLimiter::limiter($most)(Request::create('/'))])->flatten()->first();
                [$most, $minutes] = [$limit->maxAttempts, intdiv($limit->decaySeconds, 60)];
            } catch (Throwable) {
                return 'Too many requests. Wait, then try again.';
            }
        }

        return "More than {$most} requests in " . ($minutes === 1 ? 'a minute.' : "{$minutes} minutes.");
    }
}
