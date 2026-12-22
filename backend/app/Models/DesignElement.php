<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DesignElement extends Model
{
    use HasFactory;

    public $timestamps = false;

    protected $fillable = [
        'element_type',
        'element_name',
        'category',
        'default_price',
        'image_url',
        'svg_url',
        'svg_code',
        'supports_color',
        'color_parts',
        'is_active',
        'display_order',
        'stock_quantity',
        'track_stock',
        'stock_updated_at',

    ];

    protected $casts = [
        'default_price' => 'decimal:2',
        'is_active' => 'boolean',
        'display_order' => 'integer',
        'supports_color'  => 'boolean',
        'color_parts'     => 'array',
        'stock_quantity'   => 'integer',
        'track_stock'      => 'boolean',
        'stock_updated_at' => 'datetime',
    ];


    // protected $appends = ['svg_source'];

    // Resolves to the actual SVG markup the mobile app should render.
    // Priority: inline svg_code → svg_url → null (caller falls back to image_url).
    // public function getSvgSourceAttribute(): ?string {
    //     if ($this->svg_code) return $this->svg_code;
    //     if ($this->svg_url)  return url($this->svg_url); // or Storage::url(...)
    //     return null;
    // }


    protected $appends = ['svg_source'];

    public function getSvgSourceAttribute(): ?string
    {
        if (!empty($this->svg_code)) {
            return $this->svg_code;
        }
        if (!empty($this->svg_url)) {
            // Always return a RELATIVE path. The client (mobile/web)
            // is responsible for prepending its own API host.
            // This avoids APP_URL mismatches entirely.
            if (preg_match('#^https?://[^/]+(/.*)?$#', $this->svg_url, $m)) {
                return $m[1] ?? null;
            }
            return $this->svg_url;
        }
        return null;
    }

    // public function getSvgSourceAttribute(): ?string
    // {
    //     // 1. Prefer inline SVG if present
    //     if (!empty($this->svg_code)) {
    //         return $this->svg_code;
    //     }

    //     if (!empty($this->svg_url)) {
    //         // 2. If svg_url is already a full URL, extract ONLY the path
    //         //    and rebuild it against the CURRENT APP_URL. This prevents
    //         //    stale hosts (local IPs, old environments) from leaking out
    //         //    to the deployed mobile/web clients.
    //         if (preg_match('#^https?://[^/]+(/.*)?$#', $this->svg_url, $m)) {
    //             $path = $m[1] ?? '';
    //             if ($path === '') {
    //                 return null;
    //             }
    //             return url($path);
    //         }

    //         // 3. Relative path → prefix with APP_URL
    //         return url($this->svg_url);
    //     }

    //     return null;
    // }



    public function isCustomText(): bool
    {
        return strtolower((string) $this->element_type) === 'custom_text'
            || strtolower((string) $this->category) === 'custom text';
    }

    public function stockTransactions()
    {
        return $this->hasMany(DecorationStockTransaction::class, 'design_element_id');
    }
}