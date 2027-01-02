<?php

declare(strict_types=1);

namespace Soroi\Apis\Console;

use Illuminate\Console\Command;
use Soroi\Apis\SavedDoc;

final class ClearCommand extends Command
{
    protected $signature = 'apis:clear';

    protected $description = 'Delete the saved API docs';

    public function handle(SavedDoc $saved): int
    {
        $saved->clear();
        $this->components->info('Saved API docs deleted.');

        return self::SUCCESS;
    }
}
