<?php

declare(strict_types=1);

namespace Soroi\Apis\Reading;

use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\Node\FunctionLike;
use PhpParser\NodeTraverser;
use PhpParser\NodeVisitor;
use PhpParser\NodeVisitorAbstract;

final class Scope
{
    private array $writes = [];

    private array $keys = [];

    public function __construct(
        public readonly FunctionLike $function,
        public readonly ?Known $self,
        private array $given = [],
        public readonly ?Scope $outer = null,
        public readonly int $depth = 0,
    ) {
        foreach (self::ownNodes($function) as $node) $this->write($node);
    }

    public static function ownNodes(FunctionLike $function): array
    {
        $visitor = new class () extends NodeVisitorAbstract {
            public array $nodes = [];

            public function enterNode(Node $node)
            {
                if ($node instanceof FunctionLike || $node instanceof Node\Stmt\ClassLike) return NodeVisitor::DONT_TRAVERSE_CHILDREN;
                $this->nodes[] = $node;

                return null;
            }
        };
        (new NodeTraverser($visitor))->traverse($function instanceof Expr\ArrowFunction ? [$function->expr] : ($function->getStmts() ?? []));

        return $visitor->nodes;
    }

    public static function closures(FunctionLike $function): array
    {
        $visitor = new class () extends NodeVisitorAbstract {
            public array $closures = [];

            public function enterNode(Node $node)
            {
                if (!$node instanceof FunctionLike && !$node instanceof Node\Stmt\ClassLike) return null;
                if ($node instanceof Expr\Closure || $node instanceof Expr\ArrowFunction) $this->closures[] = $node;

                return NodeVisitor::DONT_TRAVERSE_CHILDREN;
            }
        };
        (new NodeTraverser($visitor))->traverse($function instanceof Expr\ArrowFunction ? [$function->expr] : ($function->getStmts() ?? []));

        return $visitor->closures;
    }

    public function find(string $name, int $position): ?array
    {
        $last = null;
        foreach ($this->writes[$name] ?? [] as $write) {
            if ($write['at'] < $position) $last = $write['value'];
        }
        if ($last !== null) return [$last, $this];
        $given = $this->given[$name] ?? null;
        if ($given !== null) return is_array($given) ? $given : [$given, $this];

        return $this->outer?->find($name, $position);
    }

    public function keysOf(string $name, int $position): array
    {
        $since = 0;
        foreach ($this->writes[$name] ?? [] as $write) {
            if ($write['at'] < $position) $since = $write['at'];
        }

        return array_filter($this->keys[$name] ?? [], fn (array $key) => $key['at'] > $since && $key['at'] < $position);
    }

    public function inside(FunctionLike $closure, array $given = []): self
    {
        return new self($closure, $this->self, $given, $this, $this->depth + 1);
    }

    private function write(Node $node): void
    {
        if ($node instanceof Expr\Assign || $node instanceof Expr\AssignRef) {
            $target = $node->var;
            if ($target instanceof Expr\Variable && is_string($target->name)) {
                $this->writes[$target->name][] = ['at' => $node->getEndFilePos(), 'value' => $node->expr];
            }
            if ($target instanceof Expr\ArrayDimFetch && $target->var instanceof Expr\Variable && is_string($target->var->name)) {
                $this->keys[$target->var->name][] = ['at' => $node->getEndFilePos(), 'key' => $target->dim, 'value' => $node->expr, 'about' => null];
            }
        }
        if ($node instanceof Node\Stmt\Foreach_ && $node->valueVar instanceof Expr\Variable && is_string($node->valueVar->name)) {
            $this->writes[$node->valueVar->name][] = ['at' => $node->expr->getEndFilePos(), 'value' => new ItemOf($node->expr)];
        }
    }
}
