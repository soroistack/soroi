<?php

return [
    'name' => env('APP_NAME', 'Laravel') . ' API',
    'about' => null,
    'path' => 'docs',
    'access' => 'local',
    'routes' => ['api/*'],
    'servers' => [
        ['name' => 'Live', 'url' => env('APP_URL', 'http://localhost')],
    ],
    'sign_in' => null,
];
