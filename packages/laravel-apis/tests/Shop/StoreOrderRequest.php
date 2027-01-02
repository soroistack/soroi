<?php

namespace Soroi\Apis\Tests\Shop;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreOrderRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'lines' => ['required', 'array'],
            'lines.*.product' => ['required', 'string', 'max:40'],
            'lines.*.quantity' => 'required|integer|between:1,20',
            /** Where the driver brings it. */
            'delivery' => ['nullable', Rule::in(['home', 'locker'])],
            'state' => $this->input('country') === 'US' ? ['required', 'string'] : ['exclude'],
        ];
    }
}
