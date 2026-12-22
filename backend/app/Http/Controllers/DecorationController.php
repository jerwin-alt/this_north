<?php

namespace App\Http\Controllers;

use App\Models\DecorationStockTransaction;
use App\Models\DesignElement;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DecorationController extends Controller
{
    public function index(Request $request)
    {
        $query = DesignElement::query()
            // ✅ Include icings (Frostings - Side / Frostings - Top) so admin can activate/deactivate them
            ->where(function ($q) {
                $q->whereNull('element_type')
                  ->orWhere('element_type', '!=', 'custom_text');
            })
            ->where(function ($q) {
                $q->whereNull('category')
                  ->orWhere('category', '!=', 'Custom Text');
            });

        if ($request->filled('search')) {
            $query->where('element_name', 'like', '%' . $request->search . '%');
        }
        if ($request->filled('category')) {
            $query->where('category', $request->category);
        }

        $items = $query->orderBy('category')->orderBy('element_name')->get()->map(fn ($el) => [
            'id' => $el->id,
            'element_name' => $el->element_name,
            'category' => $el->category,
            'element_type' => $el->element_type,
            'default_price' => (float) $el->default_price,
            'stock_quantity' => (int) $el->stock_quantity,
            'track_stock' => (bool) $el->track_stock,
            'is_active' => (bool) $el->is_active,
            'stock_updated_at' => $el->stock_updated_at?->toISOString(),
            'image_url' => $el->image_url,
            'svg_source' => $el->svg_source,
        ]);

        return response()->json(['decorations' => $items]);
    }

    public function updateStock(Request $request, DesignElement $designElement)
    {
        if ($designElement->isCustomText()) {
            throw ValidationException::withMessages(['stock' => 'Custom Text is not stock-managed.']);
        }

        $data = $request->validate([
            'stock_quantity' => 'required|integer|min:0',
            'track_stock' => 'sometimes|boolean',
            'is_active' => 'sometimes|boolean',
            'notes' => 'nullable|string|max:255',
        ]);

        $updated = DB::transaction(function () use ($designElement, $data) {
            $locked = DesignElement::where('id', $designElement->id)->lockForUpdate()->first();
            $old = (int) $locked->stock_quantity;
            $new = (int) $data['stock_quantity'];

            $locked->stock_quantity = $new;
            if (array_key_exists('track_stock', $data)) $locked->track_stock = (bool) $data['track_stock'];
            if (array_key_exists('is_active', $data)) $locked->is_active = (bool) $data['is_active'];
            $locked->stock_updated_at = now();
            $locked->save();

            if ($old !== $new) {
                DecorationStockTransaction::create([
                    'design_element_id' => $locked->id,
                    'type' => 'adjust',
                    'quantity' => $new - $old,
                    'balance_after' => $new,
                    'notes' => $data['notes'] ?? 'Manual admin adjustment',
                    'user_id' => auth()->id(),
                ]);
            }
            return $locked;
        });

        return response()->json(['decoration' => $updated]);
    }

    public function addStock(Request $request, DesignElement $designElement)
    {
        if ($designElement->isCustomText()) {
            throw ValidationException::withMessages(['stock' => 'Custom Text is not stock-managed.']);
        }

        $data = $request->validate([
            'quantity' => 'required|integer|min:1',
            'notes' => 'nullable|string|max:255',
        ]);

        $updated = DB::transaction(function () use ($designElement, $data) {
            $locked = DesignElement::where('id', $designElement->id)->lockForUpdate()->first();
            $locked->stock_quantity = (int) $locked->stock_quantity + (int) $data['quantity'];
            $locked->stock_updated_at = now();
            $locked->save();

            DecorationStockTransaction::create([
                'design_element_id' => $locked->id,
                'type' => 'add',
                'quantity' => (int) $data['quantity'],
                'balance_after' => (int) $locked->stock_quantity,
                'notes' => $data['notes'] ?? 'Stock added by admin',
                'user_id' => auth()->id(),
            ]);
            return $locked;
        });

        return response()->json(['decoration' => $updated]);
    }

    public function destroy(DesignElement $designElement)
    {
        if ($designElement->isCustomText()) {
            throw ValidationException::withMessages(['stock' => 'Custom Text cannot be deleted here.']);
        }
        $designElement->is_active = false;
        $designElement->save();
        return response()->json(['message' => 'Decoration deactivated']);
    }
}