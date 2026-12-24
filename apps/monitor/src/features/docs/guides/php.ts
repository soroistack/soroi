import type { Guide } from "~/features/docs/guide-types";

const install = {
  title: "Install",
  code: { language: "sh", code: "composer require soroi/monitor" },
};

export const phpGuides: Guide[] = [
  {
    id: "laravel",
    name: "Laravel",
    group: "PHP",
    sdk: "php",
    summary: "Laravel 10 and later. Install and set one value.",
    steps: [
      install,
      {
        title: "Add the DSN",
        text: "That is all. Laravel finds the package, and Soroi Monitor listens to Laravel's exception handler. 404s and validation errors stay out. The logged-in user and the route come with each error.",
        code: { file: ".env", language: "sh", code: "SOROI_MONITOR_DSN={DSN}" },
      },
      {
        title: "Send a test error",
        text: "If you cached the config, run php artisan config:clear first.",
        code: {
          language: "sh",
          code: `php artisan tinker --execute="report(new Exception('Soroi Monitor test error'))"`,
        },
      },
      {
        title: "Send errors that you catch",
        code: {
          language: "php",
          code: `try {
    $invoice->send();
} catch (Throwable $error) {
    report($error);
}`,
        },
      },
    ],
  },
  {
    id: "symfony",
    name: "Symfony",
    group: "PHP",
    sdk: "php",
    summary: "Symfony 6 and 7.",
    steps: [
      install,
      {
        title: "Add the DSN",
        code: { file: ".env", language: "sh", code: "SOROI_MONITOR_DSN={DSN}" },
      },
      {
        title: "Register the listener",
        text: "It sends 5xx errors. 404 and other client errors stay out.",
        code: {
          file: "config/services.yaml",
          language: "yaml",
          code: `services:
    Soroi\\Monitor\\Symfony\\ExceptionListener:
        arguments: ['%env(SOROI_MONITOR_DSN)%', '%kernel.environment%']
        tags:
            - { name: kernel.event_listener, event: kernel.exception }`,
        },
      },
    ],
  },
  {
    id: "php",
    name: "PHP",
    group: "PHP",
    sdk: "php",
    summary: "Plain PHP 8.1 and later.",
    steps: [
      install,
      {
        title: "Start Soroi Monitor",
        text: "Uncaught exceptions and fatal errors are sent.",
        code: {
          file: "index.php",
          language: "php",
          code: `<?php

require __DIR__ . '/vendor/autoload.php';

\\Soroi\\Monitor\\init(['dsn' => '{DSN}']);`,
        },
      },
      {
        title: "Send errors that you catch",
        code: {
          language: "php",
          code: `try {
    chargeCard($order);
} catch (Throwable $error) {
    \\Soroi\\Monitor\\captureException($error, ['tags' => ['order' => (string) $order->id]]);
}`,
        },
      },
    ],
  },
];
