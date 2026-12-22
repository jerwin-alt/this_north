<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DecorationStockTransaction extends Model
{
    protected $fillable = [
        'design_element_id', 'order_id', 'custom_design_id', 'user_id',
        'type', 'quantity', 'balance_after', 'notes',
    ];
}