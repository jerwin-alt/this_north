<?php

namespace App\Events;

use App\Models\Order;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class OrderCreated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Order $order) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel('admin.orders')];
    }

    public function broadcastAs(): string
    {
        return 'order.created';
    }

    public function broadcastWith(): array
    {
        $order = $this->order;

        return [
            'order' => [
                'id'             => $order->id,
                'order_number'   => $order->order_number,
                'status'         => $order->status,
                'payment_status' => $order->payment_status,
                'customer_id'    => $order->customer_id,
                'customer_name'  => $order->customer_name,
                'customer_phone' => $order->customer_phone,
                'total_amount'   => (float) $order->total_amount,
                'pickup_date'    => $order->pickup_date,
                'pickup_time'    => $order->pickup_time,
                'created_at'     => optional($order->created_at)->toISOString(),
                'item_count'     => $order->items()->count(),
            ],
        ];
    }
}