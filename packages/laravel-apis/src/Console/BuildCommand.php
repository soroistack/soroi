<?php

declare(strict_types=1);

namespace Soroi\Apis\Console;

use Illuminate\Console\Command;
use Soroi\Apis\SavedDoc;

final class BuildCommand extends Command
{
    protected $signature = 'apis:build';

    protected $description = 'Read the API docs from the code and save them for production';

    public function handle(SavedDoc $saved): int
    {
        $count = count($saved->build()['endpoints']);
        $this->components->info("API docs saved with {$count} endpoints.");

        return self::SUCCESS;
    }
}
