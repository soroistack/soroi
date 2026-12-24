<?php

declare(strict_types=1);

namespace Soroi\Monitor\Symfony;

use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

// Register it for the kernel.exception event (see the Symfony guide). It reads SOROI_MONITOR_DSN.
final class ExceptionListener
{
    public function __construct(?string $dsn = null, ?string $environment = null)
    {
        \Soroi\Monitor\init([
            'dsn' => $dsn ?? ($_ENV['SOROI_MONITOR_DSN'] ?? getenv('SOROI_MONITOR_DSN') ?: null),
            'environment' => $environment ?? ($_ENV['APP_ENV'] ?? null),
            'release' => $_ENV['SOROI_MONITOR_RELEASE'] ?? null,
            'handlers' => false,
        ]);
    }

    public function __invoke(ExceptionEvent $event): void
    {
        $error = $event->getThrowable();
        // 404, 403 and other client errors are not bugs.
        if ($error instanceof HttpExceptionInterface && $error->getStatusCode() < 500) {
            return;
        }
        $request = $event->getRequest();
        \Soroi\Monitor\captureException($error, [
            'request' => [
                'method' => $request->getMethod(),
                'url' => $request->getUri(),
                'headers' => array_map(fn ($values) => implode(', ', $values), $request->headers->all()),
            ],
            'tags' => array_filter(['route' => (string) $request->attributes->get('_route')]),
        ]);
    }
}
