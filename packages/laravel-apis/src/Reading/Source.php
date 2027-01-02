<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use PhpParser\Node;
use PhpParser\Node\FunctionLike;
use PhpParser\NodeFinder;
use PhpParser\NodeTraverser;
use PhpParser\NodeVisitor\NameResolver;
use PhpParser\Parser;
use PhpParser\ParserFactory;
use ReflectionFunctionAbstract;
use ReflectionMethod;

final class Source
{
    private array $files = [];

    private readonly Parser $parser;

    public function __construct()
    {
        $this->parser = (new ParserFactory())->createForHostVersion();
    }

    public function of(ReflectionFunctionAbstract $function): ?FunctionLike
    {
        $file = $function->getFileName();
        if ($file === false || !is_file($file)) return null;

        return $this->finder()->findFirst($this->tree($file), fn (Node $node) => $node instanceof FunctionLike
            && $node->getStartLine() <= $function->getStartLine()
            && $node->getEndLine() === $function->getEndLine()
            && ($function instanceof ReflectionMethod
                ? $node instanceof Node\Stmt\ClassMethod && $node->name->toString() === $function->getName()
                : $node instanceof Node\Expr\Closure || $node instanceof Node\Expr\ArrowFunction));
    }

    public static function isOwn(ReflectionFunctionAbstract|\ReflectionClass $of): bool
    {
        $file = $of->getFileName();

        return $file !== false && !str_contains(str_replace('\\', '/', $file), '/vendor/');
    }

    public static function about(Node $node): ?string
    {
        return self::clean($node->getDocComment()?->getText()) ?: null;
    }

    public static function clean(string|false|null $comment): string
    {
        if (!$comment) return '';
        $lines = preg_split('/\R/', preg_replace(['~^/\*+~', '~\*+/$~'], '', trim($comment)));
        $lines = array_map(fn (string $line) => trim(preg_replace('~^\s*(\*|//|#)\s?~', '', $line)), $lines);
        $text = [];
        foreach ($lines as $line) {
            if (str_starts_with($line, '@')) break;
            $text[] = $line;
        }

        return trim(preg_replace('/(?<!\n)\n(?!\n)/', ' ', trim(implode("\n", $text))));
    }

    public function finder(): NodeFinder
    {
        return new NodeFinder();
    }

    private function tree(string $file): array
    {
        return $this->files[$file] ??= (new NodeTraverser(new NameResolver()))->traverse($this->parser->parse(file_get_contents($file)) ?? []);
    }
}
