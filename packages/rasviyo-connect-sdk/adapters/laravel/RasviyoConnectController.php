<?php

namespace App\Http\Controllers\RasviyoConnect;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

/**
 * Drop-in Laravel Adapter for Rasviyo Connect (rasviyo-connect/1.0).
 * Register in routes/api.php:
 *   Route::get('/.well-known/rasviyo-connect.json', [RasviyoConnectController::class, 'discovery']);
 *   Route::prefix('api/rasviyo-connect')->group(function () {
 *       Route::get('/health', [RasviyoConnectController::class, 'health']);
 *       Route::get('/catalog', [RasviyoConnectController::class, 'catalog']);
 *       Route::post('/quote', [RasviyoConnectController::class, 'quote']);
 *       Route::post('/orders', [RasviyoConnectController::class, 'createOrder']);
 *       Route::get('/orders/{externalOrderId}', [RasviyoConnectController::class, 'orderStatus']);
 *       Route::post('/orders/{externalOrderId}/cancel', [RasviyoConnectController::class, 'cancelOrder']);
 *   });
 */
class RasviyoConnectController extends Controller
{
    private function verifyRequest(Request $request): ?JsonResponse
    {
        $secret = (string) config('services.rasviyo_connect.secret', env('RASVIYO_CONNECT_SECRET', ''));
        if ($secret === '') {
            return response()->json(['error' => 'NOT_CONFIGURED', 'message' => 'RASVIYO_CONNECT_SECRET not set'], 500);
        }

        $bearer = $request->bearerToken();
        if ($bearer && hash_equals($secret, $bearer)) {
            return null;
        }

        $ts = $request->header('X-Rasviyo-Timestamp');
        $sig = $request->header('X-Rasviyo-Signature');
        if (!$ts || !$sig || abs(time() - (int) $ts) > 300) {
            return response()->json(['error' => 'UNAUTHORIZED', 'message' => 'Missing or expired signature'], 401);
        }

        $expected = hash_hmac('sha256', $ts . '.' . $request->getContent(), $secret);
        if (!hash_equals($expected, $sig)) {
            return response()->json(['error' => 'UNAUTHORIZED', 'message' => 'Invalid HMAC-SHA256 signature'], 401);
        }

        return null;
    }

    public function discovery(): JsonResponse
    {
        return response()->json([
            'protocol' => 'rasviyo-connect/1.0',
            'sdkVersion' => '1.0.0',
            'platformType' => 'laravel',
            'mode' => config('services.rasviyo_connect.multi_tenant', false) ? 'MULTI_TENANT_HUB' : 'SINGLE_TENANT',
            'merchantName' => config('app.name'),
            'websiteUrl' => config('app.url'),
            'authMethods' => ['HMAC_SIGNED', 'BEARER_TOKEN'],
            'capabilities' => [
                'restaurantSync' => true,
                'branchSync' => true,
                'categorySync' => true,
                'itemSync' => true,
                'imageSync' => true,
                'priceSync' => true,
                'variantAddonSync' => true,
                'stockSync' => true,
                'offerSync' => true,
                'hoursSync' => true,
                'liveQuote' => true,
                'orderCreate' => true,
                'orderCancel' => true,
                'posIntegration' => true,
                'kitchenTvIntegration' => true,
                'deliveryTracking' => true,
                'webhooks' => true,
                'multiTenantFiltering' => (bool) config('services.rasviyo_connect.multi_tenant', false),
                'autoCredentialProvisioning' => true,
            ],
            'endpoints' => [
                'health' => '/api/rasviyo-connect/health',
                'authorize' => '/api/rasviyo-connect/authorize',
                'credentialRotate' => '/api/rasviyo-connect/credentials/rotate',
                'credentialRevoke' => '/api/rasviyo-connect/credentials/revoke',
                'catalog' => '/api/rasviyo-connect/catalog',
                'quote' => '/api/rasviyo-connect/quote',
                'orders' => '/api/rasviyo-connect/orders',
                'orderStatus' => '/api/rasviyo-connect/orders/{externalOrderId}',
                'orderCancel' => '/api/rasviyo-connect/orders/{externalOrderId}/cancel',
            ],
            'webhookEvents' => [
                'menu.item.updated',
                'menu.price.updated',
                'menu.availability.updated',
                'order.status.updated',
                'order.delivery.updated',
            ],
            'generatedAt' => now()->toIso8601String(),
        ]);
    }

    public function health(Request $request): JsonResponse
    {
        if ($err = $this->verifyRequest($request)) return $err;
        return response()->json(['ok' => true, 'protocol' => 'rasviyo-connect/1.0', 'timestamp' => now()->toIso8601String()]);
    }

    public function catalog(Request $request): JsonResponse
    {
        if ($err = $this->verifyRequest($request)) return $err;
        // Bind to your Laravel Eloquent models (Restaurant, Branch, Category, MenuItem, Offer)
        return response()->json([
            'tenantId' => $request->query('tenantId'),
            'syncedAt' => now()->toIso8601String(),
            'restaurants' => [],
            'categories' => [],
            'items' => [],
            'offers' => [],
        ]);
    }

    public function quote(Request $request): JsonResponse
    {
        if ($err = $this->verifyRequest($request)) return $err;
        // Recompute authoritative price, tax, stock, and delivery eligibility from your DB
        return response()->json(['serviceable' => true, 'currency' => 'INR', 'quoteId' => uniqid('qt_')]);
    }

    public function createOrder(Request $request): JsonResponse
    {
        if ($err = $this->verifyRequest($request)) return $err;
        // Enforce unique idempotency key, persist Order + POS Ticket + Kitchen TV (KDS) Ticket
        return response()->json([
            'externalOrderId' => 'LRV-' . strtoupper(bin2hex(random_bytes(4))),
            'posTicketId' => 'POS-' . rand(1000, 9999),
            'kdsTicketId' => 'KDS-' . rand(100, 999),
            'status' => 'ORDER_PLACED',
        ], 201);
    }

    public function orderStatus(Request $request, string $externalOrderId): JsonResponse
    {
        if ($err = $this->verifyRequest($request)) return $err;
        return response()->json(['externalOrderId' => $externalOrderId, 'status' => 'PREPARING', 'updatedAt' => now()->toIso8601String()]);
    }

    public function cancelOrder(Request $request, string $externalOrderId): JsonResponse
    {
        if ($err = $this->verifyRequest($request)) return $err;
        return response()->json(['cancelled' => true, 'status' => 'CANCELLED', 'reason' => (string) $request->input('reason', 'Cancelled')]);
    }
}
