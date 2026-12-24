<?php

declare(strict_types=1);

namespace Soroi\Monitor;

// Soroi Monitor for PHP. Call \Soroi\Monitor\init(['dsn' => '...']) once, early. Laravel does it for you from SOROI_MONITOR_DSN.

const SDK_VERSION = '0.1.0';
const SECRET_HEADERS = ['authorization', 'cookie', 'set-cookie', 'x-api-key', 'x-monitor-key', 'proxy-authorization'];

/** @internal Holds the client state for the request or the script. */
function &state(): array
{
    static $state = [
        'enabled' => false,
        'endpoint' => '',
        'key' => '',
        'options' => [],
        'user' => null,
        'tags' => [],
        'breadcrumbs' => [],
        'sent' => 0,
        'captured' => null,
        'files' => [],
    ];
    return $state;
}

/**
 * @param array{dsn: ?string, release?: ?string, environment?: ?string, handlers?: bool, before_send?: callable} $options
 */
function init(array $options): void
{
    $state = &state();
    $dsn = trim((string) ($options['dsn'] ?? ''));
    if ($dsn === '') {
        return;
    }
    if (!preg_match('#^(https?)://([^@/]+)@([^/]+)/([\w-]+)/?$#', $dsn, $match)) {
        error_log("[soroi monitor] The DSN \"$dsn\" is not valid. Copy it from the project's setup page.");
        return;
    }
    $state['enabled'] = true;
    $state['key'] = $match[2];
    $state['endpoint'] = "{$match[1]}://{$match[3]}/api/{$match[4]}/events";
    $state['options'] = $options;
    $state['captured'] = new \WeakMap();

    // Frameworks catch errors themselves, so they turn the global handlers off.
    if (($options['handlers'] ?? true) === true) {
        $previous = set_exception_handler(null);
        set_exception_handler(function (\Throwable $error) use ($previous): void {
            captureException($error, ['level' => 'fatal']);
            if ($previous !== null) {
                $previous($error);
                return;
            }
            throw $error;
        });
        register_shutdown_function(function (): void {
            $last = error_get_last();
            if ($last !== null && in_array($last['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {
                captureException(
                    new \ErrorException($last['message'], 0, $last['type'], $last['file'], $last['line']),
                    ['level' => 'fatal'],
                );
            }
        });
    }
}

function isEnabled(): bool
{
    return state()['enabled'];
}

/** @param array{id?: string|int, email?: string}|null $user */
function setUser(?array $user): void
{
    state()['user'] = $user;
}

function setTag(string $key, string $value): void
{
    state()['tags'][$key] = $value;
}

function addBreadcrumb(string $category, string $message, string $level = 'info'): void
{
    $state = &state();
    $state['breadcrumbs'][] = [
        'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
        'category' => $category,
        'message' => mb_substr($message, 0, 1000),
        'level' => $level,
    ];
    $state['breadcrumbs'] = array_slice($state['breadcrumbs'], -50);
}

/**
 * Sends the error to Soroi Monitor. Returns the event id, or null when the SDK is off.
 *
 * @param array{level?: string, tags?: array<string, string>, user?: array, request?: array} $context
 */
function captureException(\Throwable $error, array $context = []): ?string
{
    $state = &state();
    if (!$state['enabled'] || isset($state['captured'][$error])) {
        return null;
    }
    // The same error often reaches two handlers, e.g. the framework and the shutdown function.
    $state['captured'][$error] = true;

    return send([
        'level' => $context['level'] ?? 'error',
        'exception' => [
            'type' => (new \ReflectionClass($error))->getShortName(),
            'message' => $error->getMessage(),
            'frames' => frames($error),
        ],
    ], $context);
}

function captureMessage(string $message, string $level = 'info', array $context = []): ?string
{
    if (!state()['enabled']) {
        return null;
    }
    return send(['level' => $level, 'message' => $message], $context);
}

/** @internal Frames newest call first, with the source lines around app code. */
function frames(\Throwable $error): array
{
    $trace = $error->getTrace();
    // PHP puts the function name one step after its file and line, so they are paired up here.
    $locations = [['file' => $error->getFile(), 'line' => $error->getLine()]];
    foreach ($trace as $step) {
        $locations[] = ['file' => $step['file'] ?? null, 'line' => $step['line'] ?? null];
    }
    $start = 0;
    // A PHP warning becomes an ErrorException inside the framework's error handler.
    // The frames of that handler come first, so they are skipped up to the line that failed.
    if ($error instanceof \ErrorException) {
        foreach ($locations as $index => $location) {
            if ($index > 0 && $location == $locations[0]) {
                $start = $index;
                break;
            }
        }
    }
    $frames = [];
    foreach (array_slice($locations, $start, null, true) as $index => $location) {
        if ($location['file'] === null) {
            continue;
        }
        $step = $trace[$index] ?? null;
        $function = $step === null
            ? null
            : (isset($step['class']) ? $step['class'] . ($step['type'] ?? '::') : '') . $step['function'];
        // PHP 8.4 names closures "{closure:/full/path/file.php:12}". The path only adds noise.
        $function = $function === null ? null : preg_replace('/\{closure:[^}]*\}/', '{closure}', $function);
        $inApp = !str_contains($location['file'], '/vendor/');
        $frames[] = [
            'file' => $location['file'],
            'function' => $function,
            'line' => $location['line'],
            'inApp' => $inApp,
            'context' => $inApp ? sourceContext($location['file'], (int) $location['line']) : null,
        ];
    }
    return array_slice($frames, 0, 50);
}

/** @internal */
function sourceContext(string $file, int $line): ?array
{
    $state = &state();
    if (!array_key_exists($file, $state['files'])) {
        $state['files'][$file] = is_readable($file) ? file($file, FILE_IGNORE_NEW_LINES) : null;
    }
    $lines = $state['files'][$file];
    if ($lines === null || !isset($lines[$line - 1])) {
        return null;
    }
    $clip = fn (string $text): string => mb_substr($text, 0, 300);
    return [
        'pre' => array_map($clip, array_slice($lines, max(0, $line - 6), min(5, $line - 1))),
        'line' => $clip($lines[$line - 1]),
        'post' => array_map($clip, array_slice($lines, $line, 5)),
    ];
}

/** @internal */
function currentRequest(): ?array
{
    if (PHP_SAPI === 'cli' || !isset($_SERVER['REQUEST_METHOD'])) {
        return null;
    }
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $headers = [];
    foreach ($_SERVER as $name => $value) {
        if (str_starts_with($name, 'HTTP_')) {
            $headers[strtolower(str_replace('_', '-', substr($name, 5)))] = (string) $value;
        }
    }
    return [
        'method' => $_SERVER['REQUEST_METHOD'],
        'url' => $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . ($_SERVER['REQUEST_URI'] ?? '/'),
        'headers' => $headers,
    ];
}

/** @internal */
function send(array $event, array $context): ?string
{
    $state = &state();
    // One request or job must not flood the server.
    if (++$state['sent'] > 30) {
        return null;
    }
    $request = $context['request'] ?? currentRequest();
    if ($request !== null) {
        $request['headers'] = array_filter(
            $request['headers'] ?? [],
            fn ($name) => !in_array(strtolower((string) $name), SECRET_HEADERS, true),
            ARRAY_FILTER_USE_KEY,
        );
    }
    $id = bin2hex(random_bytes(16));
    $event = array_filter([
        'id' => $id,
        'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
        'platform' => 'php',
        'sdk' => ['name' => 'soroi.php', 'version' => SDK_VERSION],
        'release' => $state['options']['release'] ?? null,
        'environment' => $state['options']['environment'] ?? null,
        'request' => $request,
        'user' => $context['user'] ?? $state['user'],
        'tags' => array_merge(
            ['runtime' => 'php ' . PHP_VERSION, 'os' => PHP_OS_FAMILY, 'server' => (string) gethostname()],
            $state['tags'],
            $context['tags'] ?? [],
        ),
        'breadcrumbs' => $state['breadcrumbs'],
    ] + $event, fn ($value) => $value !== null);

    $beforeSend = $state['options']['before_send'] ?? null;
    if (is_callable($beforeSend)) {
        $event = $beforeSend($event);
        if ($event === null) {
            return null;
        }
    }
    post($state['endpoint'], $state['key'], json_encode($event, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE));
    return $id;
}

/** @internal Short timeouts: a slow Soroi Monitor server must never slow the app down much. */
function post(string $endpoint, string $key, string|false $body): void
{
    if ($body === false) {
        return;
    }
    $headers = ['Content-Type: application/json', 'X-Monitor-Key: ' . $key];
    if (function_exists('curl_init')) {
        $curl = curl_init($endpoint);
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 1,
            CURLOPT_TIMEOUT => 2,
        ]);
        curl_exec($curl);
        return;
    }
    @file_get_contents($endpoint, false, stream_context_create([
        'http' => ['method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $body, 'timeout' => 2],
    ]));
}
