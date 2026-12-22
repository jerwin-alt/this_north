<?php

namespace App\Http\Controllers;

use App\Models\DesignElement;
use Illuminate\Http\Request;

class DesignElementController extends Controller
{
    /**
     * Get all active design elements, grouped by category.
     */
    public function index()
    {
        $elements = DesignElement::where('is_active', true)
            ->orderBy('category')
            ->orderBy('element_name')
            ->get();

        $grouped = [];
        foreach ($elements as $el) {
            // Exclude Custom Text from catalog (it's customer-generated, not stock-managed)
            if ($el->isCustomText()) continue;

            $cat = $el->category ?: 'Uncategorized';
            $grouped[$cat][] = [
                'id' => $el->id,
                'element_name' => $el->element_name,
                'element_type' => $el->element_type,
                'category' => $cat,
                'image_url' => $el->image_url,
                'svg_source' => $el->svg_source,
                'supports_color' => (bool) $el->supports_color,
                'color_parts' => $el->color_parts,
                'default_price' => (float) $el->default_price,
                'stock_quantity' => $el->track_stock ? (int) $el->stock_quantity : null,
                'track_stock' => (bool) $el->track_stock,
                'is_active' => (bool) $el->is_active,
            ];
        }

        return response()->json([
            'elements' => $grouped,
            'categories' => array_keys($grouped),
        ]);
    }
}