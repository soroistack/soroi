<?php

declare(strict_types=1);

namespace Soroi\Apis\Nova;

use Illuminate\Http\Request;
use Laravel\Nova\Menu\MenuItem;
use Laravel\Nova\Menu\MenuSection;
use Laravel\Nova\Tool;

final class ApiDocs extends Tool
{
    public function menu(Request $request): MenuSection
    {
        return MenuSection::make('API', [
            MenuItem::externalLink('API docs', route('soroi-apis.page'))->openInNewTab(),
        ], 'code-bracket')->collapsable();
    }
}
