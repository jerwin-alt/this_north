<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('design_elements', function (Blueprint $table) {
            if (!Schema::hasColumn('design_elements', 'stock_quantity')) {
                $table->integer('stock_quantity')->default(0)->after('default_price');
            }
            if (!Schema::hasColumn('design_elements', 'track_stock')) {
                $table->boolean('track_stock')->default(true)->after('stock_quantity');
            }
            if (!Schema::hasColumn('design_elements', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('track_stock');
            }
            if (!Schema::hasColumn('design_elements', 'stock_updated_at')) {
                $table->timestamp('stock_updated_at')->nullable()->after('is_active');
            }
        });
    }

    public function down(): void
    {
        Schema::table('design_elements', function (Blueprint $table) {
            $table->dropColumn(['stock_quantity', 'track_stock', 'stock_updated_at']);
        });
    }
};