<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('decoration_stock_transactions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('design_element_id');
            $table->unsignedBigInteger('order_id')->nullable();
            $table->unsignedBigInteger('custom_design_id')->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('type'); // initial, add, adjust, deduct, reserve, release, restore
            $table->integer('quantity'); // positive or negative delta
            $table->integer('balance_after');
            $table->string('notes')->nullable();
            $table->timestamps();

            $table->index(['design_element_id', 'type']);
            $table->index(['order_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('decoration_stock_transactions');
    }
};