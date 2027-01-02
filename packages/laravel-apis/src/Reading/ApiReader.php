<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Contracts\Routing\UrlRoutable;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Illuminate\Routing\Router;
use Illuminate\Support\Str;
use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\Node\FunctionLike;
use PhpParser\Node\Identifier;
use PhpParser\Node\Name;
use ReflectionClass;
use ReflectionFunction;
use ReflectionMethod;
use ReflectionNamedType;
use Soroi\Apis\Attributes\Answer;
use Soroi\Apis\Attributes\AnswerField;
use Soroi\Apis\Attributes\Endpoint;
use Soroi\Apis\Attributes\Input;

final class ApiReader
{
    private const READS = [
        'input' => 'string', 'get' => 'string', 'string' => 'string', 'str' => 'string', 'query' => 'string',
        'integer' => 'integer', 'float' => 'number', 'boolean' => 'boolean', 'date' => 'date', 'file' => 'file', 'array' => 'array',
    ];

    public function __construct(
        private readonly Router $router,
        private readonly Source $source,
        private readonly RuleReader $rules,
        private readonly AnswerReader $answers,
        private readonly SignInReader $signIn,
        private readonly ValueReader $values,
        private readonly ModelReader $models,
    ) {
    }

    public function read(): array
    {
        app(Kernel::class);
        $headers = [];
        $values = [];
        $endpoints = [];
        foreach ($this->router->getRoutes()->getRoutes() as $route) {
            if (!$this->isListed($route)) continue;
            [$endpoint, $header] = $this->endpoint($route) ?? [null, null];
            if ($endpoint === null) continue;
            $endpoints[] = $endpoint;
            if ($header === null || ($headers !== [] && !isset($headers[$header[0]]))) continue;
            $headers[$header[0]] = $header[1];
            $values[$header[2]] = $this->clean(['name' => $header[2], 'about' => config('soroi-apis.sign_in'), 'secret' => true]);
        }

        return $this->clean([
            'name' => config('soroi-apis.name'),
            'about' => config('soroi-apis.about'),
            'servers' => config('soroi-apis.servers'),
            'headers' => $headers ?: new \stdClass(),
            'values' => array_values($values),
            'endpoints' => $endpoints,
        ]);
    }

    private function isListed(Route $route): bool
    {
        $listed = false;
        foreach ((array) config('soroi-apis.routes') as $pattern) {
            if (str_starts_with($pattern, '!') && Str::is(substr($pattern, 1), $route->uri())) return false;
            $listed = $listed || Str::is($pattern, $route->uri());
        }

        return $listed;
    }

    private function endpoint(Route $route): ?array
    {
        $action = $this->action($route);
        if ($action === null || !Source::isOwn($action)) return null;
        $class = $action instanceof ReflectionMethod ? new ReflectionClass($route->getControllerClass()) : null;
        $told = $this->attribute($action, Endpoint::class);
        $groupTold = $class === null ? null : $this->attribute($class, Endpoint::class);
        if ($told?->hidden || $groupTold?->hidden) return null;

        $method = $route->methods()[0];
        $function = $this->source->of($action);
        $scope = $function === null ? null : new Scope($function, $class === null ? null : Known::of($class->getName()));
        [$header, $refusals] = $this->signIn->read($route);

        $path = $this->pathParams($route, $action);
        $inputs = $this->rules->read($action, $function, $scope, $method, $route->uri());
        $invalid = $inputs->fields === [] ? null : $this->invalid($inputs);
        $headerInputs = Shape::object([]);
        if ($scope !== null) $this->readInputs($function, $scope, $inputs, $headerInputs);

        $answers = $scope === null ? [new AnswerShape(200)] : $this->answers->read($scope);
        $pages = $this->pages($function, $scope);
        if ($pages !== null && !isset($inputs->fields[$pages])) $inputs->fields = [$pages => $this->pageInput($pages), ...$inputs->fields];
        if ($invalid !== null) $answers[] = $invalid;
        if ($this->isBound($route, $action)) $answers[] = AnswerShape::error(404);
        array_push($answers, ...$refusals);

        $this->tellInputs($action, $path, $inputs, $headerInputs, $method);
        if ($class !== null) $this->tellAnswers($class, $answers);
        $this->tellAnswers($action, $answers);

        [$name, $about] = $this->described($action);
        $onUrl = in_array($method, ['GET', 'DELETE'], true);
        $group = $told?->group ?? $groupTold?->group ?? $groupTold?->name ?? $this->group($route, $class);

        return [$this->clean([
            'method' => $method,
            'path' => '/' . ltrim(preg_replace('/\{(\w+)(?::\w+)?\??\}/', '{$1}', $route->uri()), '/'),
            'name' => $told?->name ?? $name ?? $this->name($route, $class, $action),
            'group' => $group,
            'about' => $told?->about ?? $about,
            'auth' => $header !== null ?: null,
            'params' => [
                ...$this->params($path, 'path'),
                ...($onUrl ? $this->params($inputs, 'query') : []),
                ...$this->params($headerInputs, 'header'),
            ],
            'body' => $onUrl || $inputs->fields === [] ? null : $this->body($inputs),
            'responses' => $this->responses($answers, $action),
        ]), $header];
    }

    private function action(Route $route): ReflectionMethod|ReflectionFunction|null
    {
        $uses = $route->getAction('uses');
        if ($uses instanceof \Closure) return new ReflectionFunction($uses);
        $class = $route->getControllerClass();
        $method = $route->getActionMethod();
        if ($class === null || !class_exists($class)) return null;
        if ($method === $class || $method === $route->getActionName()) $method = '__invoke';

        return method_exists($class, $method) ? new ReflectionMethod($class, $method) : null;
    }

    private function pathParams(Route $route, ReflectionMethod|ReflectionFunction $action): Shape
    {
        $params = Shape::object([]);
        preg_match_all('/\{(\w+)(?::\w+)?(\?)?\}/', $route->uri(), $found, PREG_SET_ORDER);
        foreach ($found as $match) {
            $type = $this->parameterType($action, $match[1]);
            $shape = match (true) {
                $type !== null && is_a($type, \Illuminate\Database\Eloquent\Model::class, true) => $this->models->key($type, $route->bindingFieldFor($match[1])),
                $type !== null && enum_exists($type) => TypeText::enum($type),
                $type === 'int', preg_match('/^\[0-9\]\+$|^\\\\d\+$/', $route->wheres[$match[1]] ?? '') === 1 => new Shape('integer'),
                default => new Shape('string'),
            };
            $shape->optional = isset($match[2]);
            $name = $route->bindingFieldFor($match[1]) ?? $match[1];
            $shape->example = $shape->exampleFor($name);
            $params->fields[$match[1]] = $shape;
        }

        return $params;
    }

    private function parameterType(ReflectionMethod|ReflectionFunction $action, string $name): ?string
    {
        foreach ($action->getParameters() as $parameter) {
            if (in_array($parameter->getName(), [$name, Str::camel($name)], true) && $parameter->getType() instanceof ReflectionNamedType) return $parameter->getType()->getName();
        }

        return null;
    }

    private function isBound(Route $route, ReflectionMethod|ReflectionFunction $action): bool
    {
        return collect($route->parameterNames())->contains(fn (string $name) => is_a((string) $this->parameterType($action, $name), UrlRoutable::class, true));
    }

    private function readInputs(FunctionLike $function, Scope $scope, Shape $inputs, Shape $headers): void
    {
        $calls = $this->source->finder()->find($function->getStmts() ?? [], fn (Node $node) => $node instanceof Expr\MethodCall && $node->name instanceof Identifier && $node->getArgs() !== []);
        foreach ($calls as $call) {
            $read = $call->name->toString();
            if (($read !== 'header' && !isset(self::READS[$read])) || !$this->isRequest($call->var, $scope)) continue;
            $name = Constant::of($call->getArgs()[0]->value, $scope);
            if (!is_string($name) || $name === '') continue;
            if ($read === 'header') {
                if (!in_array(strtolower($name), ['authorization', 'accept', 'content-type', 'user-agent'], true)) $headers->fields[$name] ??= (new Shape('string'))->maybe();
                continue;
            }
            if (str_contains($name, '.') || isset($inputs->fields[$name])) continue;
            $inputs->fields[$name] = (new Shape(self::READS[$read]))->maybe();
        }
    }

    private function isRequest(Expr $expr, Scope $scope): bool
    {
        if ($expr instanceof Expr\FuncCall && $expr->name instanceof Name && $expr->name->getLast() === 'request') return true;

        return $expr instanceof Expr\Variable && ($this->values->known($expr, $scope)?->isA(Request::class) ?? false);
    }

    private function pages(?FunctionLike $function, ?Scope $scope): ?string
    {
        if ($function === null || $scope === null) return null;
        $call = $this->source->finder()->findFirst($function->getStmts() ?? [], fn (Node $node) => $node instanceof Expr\CallLike && !$node instanceof Expr\New_
            && $node->name instanceof Identifier && in_array($node->name->toString(), ['paginate', 'simplePaginate', 'cursorPaginate'], true));

        return match ($call?->name->toString()) {
            null => null,
            'cursorPaginate' => 'cursor',
            default => 'page',
        };
    }

    private function pageInput(string $name): Shape
    {
        $shape = $name === 'page' ? new Shape('integer', example: 1) : new Shape('string', example: 'eyJpZCI6MjV9');

        return $shape->told($name === 'page' ? 'The page to read, from 1.' : 'The next_cursor or prev_cursor of an earlier answer.')->maybe();
    }

    private function invalid(Shape $inputs): AnswerShape
    {
        $required = collect($inputs->fields)->filter(fn (Shape $field) => !$field->optional)->keys()->first();
        $name = $required ?? array_key_first($inputs->fields);
        $label = str_replace('_', ' ', Str::snake((string) $name));
        $message = $required === null ? "The {$label} field is invalid." : "The {$label} field is required.";

        return new AnswerShape(422, Shape::object([
            'message' => new Shape('string', example: $message),
            'errors' => new Shape('object', example: [$name => [$message]]),
        ]), 'A field is missing or wrong. The errors name each one.');
    }

    private function tellInputs(ReflectionMethod|ReflectionFunction $action, Shape $path, Shape $inputs, Shape $headers, string $method): void
    {
        foreach ($action->getAttributes(Input::class) as $attribute) {
            $input = $attribute->newInstance();
            $among = match ($input->in) {
                'header' => $headers,
                'path' => $path,
                null => isset($path->fields[$input->name]) ? $path : (isset($headers->fields[$input->name]) ? $headers : $inputs),
                default => $inputs,
            };
            if ($among->describe($input->name, $input->about, $input->example, $input->type, $input->required, $input->options)) continue;
            $shape = new Shape($input->type ?? 'string', example: $input->example, options: $input->options ?? []);
            $shape->optional = !$input->required;
            $shape->about = $input->about;
            $among === $inputs ? $among->put(str_replace('[]', '.*', $input->name), $shape) : $among->fields[$input->name] = $shape;
        }
    }

    private function tellAnswers(ReflectionClass|ReflectionMethod|ReflectionFunction $on, array $answers): void
    {
        foreach ($on->getAttributes(AnswerField::class) as $attribute) {
            $field = $attribute->newInstance();
            foreach ($answers as $answer) {
                if ($answer->status >= 300 || $answer->shape === null) continue;
                foreach ([$field->name, "data.{$field->name}", "data[].{$field->name}"] as $path) {
                    if ($answer->shape->describe($path, $field->about, $field->example, $field->type)) break;
                }
            }
        }
    }

    private function params(Shape $shape, string $in): array
    {
        $params = [];
        foreach ($shape->fields ?? [] as $name => $field) {
            if ($in === 'query' && $field->fields !== null) {
                foreach ($this->params(Shape::object($field->fields), $in) as $inner) $params[] = ['name' => $name . preg_replace('/^[^\[]+/', '[$0]', $inner['name'])] + $inner;
                continue;
            }
            $example = $field->exampleFor((string) $name);
            $list = $in === 'query' && $field->type === 'array';
            $params[] = $this->clean([
                'name' => $list ? "{$name}[]" : (string) $name,
                'in' => $in,
                'type' => $field->type === 'any' ? null : $field->label(),
                'required' => $field->optional ? null : true,
                'about' => $field->about,
                'example' => $list && is_array($example) ? $example[0] ?? null : (is_scalar($example) ? $example : null),
                'options' => $field->options ?: $field->item?->options ?: null,
            ]);
        }

        return $params;
    }

    private function body(Shape $inputs): array
    {
        return $this->clean([
            'type' => $this->hasFile($inputs) ? 'multipart' : 'json',
            'fields' => $inputs->rows(),
            'example' => $inputs->exampleFor(''),
        ]);
    }

    private function hasFile(Shape $shape): bool
    {
        return $shape->type === 'file' || ($shape->item !== null && $this->hasFile($shape->item)) || collect($shape->fields ?? [])->contains($this->hasFile(...));
    }

    private function responses(array $answers, ReflectionMethod|ReflectionFunction $action): array
    {
        $responses = [];
        foreach (collect($answers)->groupBy('status')->sortKeys() as $status => $same) {
            $best = $same->first(fn (AnswerShape $answer) => $answer->shape !== null && $answer->shape->type !== 'any') ?? $same->first();
            $texts = $same->pluck('about')->filter()->unique()->values();
            $responses[$status] = $this->clean([
                'status' => $status,
                'about' => $status < 400 || $texts->count() > 1 || $best->shape === null || $texts->first() !== ($best->shape->fields['message']->example ?? null) ? $texts->implode("\n") ?: null : null,
                'fields' => $status < 400 ? ($best->shape?->rows() ?: null) : null,
                'example' => $best->shape === null || $best->shape->type === 'any' ? null : $best->shape->exampleFor(''),
            ]);
        }
        foreach ($action->getAttributes(Answer::class) as $attribute) {
            $answer = $attribute->newInstance();
            $responses[$answer->status] = [...($responses[$answer->status] ?? ['status' => $answer->status]), ...$this->clean(['about' => $answer->about, 'example' => $answer->example])];
        }
        ksort($responses);

        return array_values($responses);
    }

    private function described(ReflectionMethod|ReflectionFunction $action): array
    {
        $text = Source::clean($action->getDocComment());
        if ($text === '') return [null, null];
        [$first, $rest] = explode("\n\n", $text, 2) + [1 => null];
        if (mb_strlen($first) > 80) return [null, $text];

        return [rtrim($first, '.'), $rest];
    }

    private function name(Route $route, ?ReflectionClass $class, ReflectionMethod|ReflectionFunction $action): string
    {
        if ($class === null) return $route->getName() ? Str::ucfirst($this->words($route->getName())) : $route->methods()[0] . ' /' . $route->uri();
        $thing = $this->words(Str::replaceLast('Controller', '', $class->getShortName()));

        return match ($action->getName()) {
            'index' => 'List ' . Str::plural($thing),
            'show' => "Get {$thing}",
            'store' => "Create {$thing}",
            'update' => "Update {$thing}",
            'destroy' => "Delete {$thing}",
            '__invoke', 'handle' => Str::ucfirst($thing),
            default => Str::ucfirst($this->words($action->getName())),
        };
    }

    private function words(string $name): string
    {
        $words = preg_split('/[._\-]+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/', $name, flags: PREG_SPLIT_NO_EMPTY);

        return implode(' ', array_map(fn (string $word) => strlen($word) > 1 && $word === strtoupper($word) ? $word : strtolower($word), $words));
    }

    private function group(Route $route, ?ReflectionClass $class): string
    {
        if ($class !== null) return Str::plural(Str::ucfirst($this->words(Str::replaceLast('Controller', '', $class->getShortName()))));
        $parts = array_filter(explode('/', $route->uri()), fn (string $part) => !str_contains($part, '{') && $part !== 'api' && !preg_match('/^v\d+$/', $part));

        return Str::headline(reset($parts) ?: 'Other');
    }

    private function attribute(ReflectionClass|ReflectionMethod|ReflectionFunction $on, string $attribute): ?object
    {
        return ($on->getAttributes($attribute)[0] ?? null)?->newInstance();
    }

    private function clean(array $values): array
    {
        return array_filter($values, fn (mixed $value) => $value !== null && $value !== []);
    }
}
