<?php

namespace App\Services;

use App\Models\DecorationStockTransaction;
use App\Models\DesignElement;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DecorationStockService
{
    /**
     * Parse decorations JSON / array and aggregate counts by element_id,
     * skipping custom_text decorations (element_id <= 0 or element_type custom_text).
     */
    public static function aggregateRequirements($decorations): array
    {
        if (is_string($decorations)) {
            $decorations = json_decode($decorations, true) ?: [];
        }
        $counts = [];
        foreach ($decorations as $dec) {
            if (!is_array($dec)) continue;
            $elId = $dec['element_id'] ?? null;
            $isCustom = ($dec['colors']['__customText']['element_type'] ?? null) === 'custom_text'
                || ($dec['element_type'] ?? null) === 'custom_text'
                || !$elId || $elId <= 0;
            if ($isCustom) continue;
            $counts[$elId] = ($counts[$elId] ?? 0) + 1;
        }
        return $counts;
    }

    public static function validateOnly(array $requirements): void
    {
        if (empty($requirements)) return;
        $elements = DesignElement::whereIn('id', array_keys($requirements))->get()->keyBy('id');
        foreach ($requirements as $id => $needed) {
            $el = $elements[$id] ?? null;
            if (!$el || !$el->is_active) {
                throw ValidationException::withMessages([
                    'decorations' => "Decoration #{$id} is no longer available.",
                ]);
            }
            if ($el->track_stock && (int) $el->stock_quantity < $needed) {
                throw ValidationException::withMessages([
                    'decorations' => "Insufficient stock for {$el->element_name}. Available: {$el->stock_quantity}, requested: {$needed}.",
                ]);
            }
        }
    }

    public static function deductForOrder(int $orderId, array $requirements, ?int $userId = null): void
    {
        if (empty($requirements)) return;

        DB::transaction(function () use ($orderId, $requirements, $userId) {
            $elements = DesignElement::whereIn('id', array_keys($requirements))
                ->lockForUpdate()->get()->keyBy('id');

            foreach ($requirements as $id => $needed) {
                $el = $elements[$id] ?? null;
                if (!$el || !$el->is_active) {
                    throw ValidationException::withMessages([
                        'decorations' => "Decoration #{$id} is no longer available.",
                    ]);
                }
                if (!$el->track_stock) continue;

                // Prevent duplicate deduction for same order + element
                $already = DecorationStockTransaction::where('order_id', $orderId)
                    ->where('design_element_id', $el->id)
                    ->whereIn('type', ['deduct', 'reserve'])
                    ->exists();
                if ($already) continue;

                if ((int) $el->stock_quantity < $needed) {
                    throw ValidationException::withMessages([
                        'decorations' => "Insufficient stock for {$el->element_name}. Available: {$el->stock_quantity}, requested: {$needed}.",
                    ]);
                }

                $el->stock_quantity = (int) $el->stock_quantity - $needed;
                $el->stock_updated_at = now();
                $el->save();

                DecorationStockTransaction::create([
                    'design_element_id' => $el->id,
                    'order_id' => $orderId,
                    'user_id' => $userId,
                    'type' => 'deduct',
                    'quantity' => -$needed,
                    'balance_after' => (int) $el->stock_quantity,
                    'notes' => "Deducted for order #{$orderId}",
                ]);
            }
        });
    }

    public static function restoreForOrder(int $orderId, string $reason = 'Order cancelled/rejected'): void
    {
        DB::transaction(function () use ($orderId, $reason) {
            $txs = DecorationStockTransaction::where('order_id', $orderId)
                ->whereIn('type', ['deduct', 'reserve'])
                ->get();

            // Check if already restored
            $restoredExists = DecorationStockTransaction::where('order_id', $orderId)
                ->whereIn('type', ['restore', 'release'])
                ->exists();
            if ($restoredExists) return;

            foreach ($txs as $tx) {
                $qty = abs((int) $tx->quantity);
                if ($qty <= 0) continue;
                $el = DesignElement::where('id', $tx->design_element_id)->lockForUpdate()->first();
                if (!$el) continue;

                $el->stock_quantity = (int) $el->stock_quantity + $qty;
                $el->stock_updated_at = now();
                $el->save();

                DecorationStockTransaction::create([
                    'design_element_id' => $el->id,
                    'order_id' => $orderId,
                    'type' => 'restore',
                    'quantity' => $qty,
                    'balance_after' => (int) $el->stock_quantity,
                    'notes' => $reason,
                ]);
            }
        });
    }
}