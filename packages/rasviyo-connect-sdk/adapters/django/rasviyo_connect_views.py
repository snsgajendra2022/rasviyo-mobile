"""
Rasviyo Connect SDK — Python / Django Reference Views (Protocol: rasviyo-connect/1.0)

urls.py wiring:
    path(".well-known/rasviyo-connect.json", rasviyo_discovery),
    path("api/rasviyo-connect/health", rasviyo_health),
    path("api/rasviyo-connect/authorize", rasviyo_authorize),
    path("api/rasviyo-connect/credentials/rotate", rasviyo_rotate),
    path("api/rasviyo-connect/credentials/revoke", rasviyo_revoke),
    path("api/rasviyo-connect/catalog", rasviyo_catalog),
    path("api/rasviyo-connect/quote", rasviyo_quote),
    path("api/rasviyo-connect/orders", rasviyo_orders),
    path("api/rasviyo-connect/orders/<str:external_order_id>", rasviyo_order_status),
    path("api/rasviyo-connect/orders/<str:external_order_id>/cancel", rasviyo_order_cancel),
"""

import hashlib
import hmac
import json
import os
import time
from datetime import datetime, timezone
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

PROTOCOL = "rasviyo-connect/1.0"
SDK_VERSION = "1.1.0"
MAX_REPLAY_WINDOW_SECONDS = 300


def _get_api_secret() -> str:
    return os.environ.get("RASVIYO_CONNECT_API_SECRET", "")


def _verify_hmac(request) -> bool:
    secret = _get_api_secret()
    timestamp = request.headers.get("X-Rasviyo-Timestamp", "")
    signature = request.headers.get("X-Rasviyo-Signature", "")
    if not secret or not timestamp or not signature:
        return False
    try:
        ts_int = int(timestamp)
    except ValueError:
        return False
    if abs(int(time.time()) - ts_int) > MAX_REPLAY_WINDOW_SECONDS:
        return False
    raw_body = request.body.decode("utf-8") if request.method != "GET" else ""
    expected = hmac.new(
        secret.encode("utf-8"),
        f"{timestamp}.{raw_body}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, signature.strip())


@require_GET
def rasviyo_discovery(request):
    """Public discovery manifest — exposes non-sensitive metadata only."""
    return JsonResponse(
        {
            "protocol": PROTOCOL,
            "sdkVersion": SDK_VERSION,
            "platformType": "django",
            "mode": "SINGLE_TENANT",
            "merchantName": os.environ.get("RASVIYO_MERCHANT_NAME", "Django Restaurant Platform"),
            "websiteUrl": f"{request.scheme}://{request.get_host()}",
            "authMethods": ["HMAC_SIGNED", "BEARER_TOKEN"],
            "capabilities": {
                "restaurantSync": True,
                "branchSync": True,
                "categorySync": True,
                "itemSync": True,
                "imageSync": True,
                "priceSync": True,
                "variantAddonSync": True,
                "stockSync": True,
                "offerSync": True,
                "hoursSync": True,
                "liveQuote": True,
                "orderCreate": True,
                "orderCancel": True,
                "posIntegration": True,
                "kitchenTvIntegration": False,
                "deliveryTracking": False,
                "webhooks": True,
                "multiTenantFiltering": False,
                "autoCredentialProvisioning": True,
            },
            "endpoints": {
                "health": "/api/rasviyo-connect/health",
                "authorize": "/api/rasviyo-connect/authorize",
                "credentialRotate": "/api/rasviyo-connect/credentials/rotate",
                "credentialRevoke": "/api/rasviyo-connect/credentials/revoke",
                "catalog": "/api/rasviyo-connect/catalog",
                "quote": "/api/rasviyo-connect/quote",
                "orders": "/api/rasviyo-connect/orders",
                "orderStatus": "/api/rasviyo-connect/orders/{externalOrderId}",
                "orderCancel": "/api/rasviyo-connect/orders/{externalOrderId}/cancel",
            },
            "webhookEvents": [
                "menu.item.updated",
                "menu.price.updated",
                "menu.availability.updated",
                "order.status.updated",
            ],
            "generatedAt": datetime.now(timezone.utc).isoformat(),
        }
    )


@require_GET
def rasviyo_health(request):
    if not _verify_hmac(request):
        return JsonResponse({"error": "INVALID_SIGNATURE"}, status=401)
    return JsonResponse({"ok": True, "protocol": PROTOCOL, "platformType": "django", "timestamp": datetime.now(timezone.utc).isoformat()})


@csrf_exempt
@require_POST
def rasviyo_authorize(request):
    payload = json.loads(request.body.decode("utf-8") or "{}")
    expected_grant = os.environ.get("RASVIYO_PAIRING_GRANT", "")
    grant_code = str(payload.get("grantCode", ""))
    if expected_grant and not hmac.compare_digest(expected_grant, grant_code):
        return JsonResponse({"error": "INVALID_GRANT_CODE"}, status=403)
    new_secret = str(payload.get("apiSecret", ""))
    if len(new_secret) < 32:
        return JsonResponse({"error": "WEAK_SECRET"}, status=400)
    # Persist new_secret encrypted in Django secrets/KMS store in production
    return JsonResponse({"authorized": True, "protocol": PROTOCOL, "establishedAt": datetime.now(timezone.utc).isoformat()})


@csrf_exempt
@require_POST
def rasviyo_rotate(request):
    if not _verify_hmac(request):
        return JsonResponse({"error": "INVALID_SIGNATURE"}, status=401)
    return JsonResponse({"rotated": True, "rotatedAt": datetime.now(timezone.utc).isoformat()})


@csrf_exempt
@require_POST
def rasviyo_revoke(request):
    if not _verify_hmac(request):
        return JsonResponse({"error": "INVALID_SIGNATURE"}, status=401)
    return JsonResponse({"revoked": True, "revokedAt": datetime.now(timezone.utc).isoformat()})


@require_GET
def rasviyo_catalog(request):
    if not _verify_hmac(request):
        return JsonResponse({"error": "INVALID_SIGNATURE"}, status=401)
    # Wire to Django ORM Restaurant, Branch, Category, MenuItem models
    return JsonResponse(
        {
            "tenantId": request.GET.get("tenantId"),
            "syncedAt": datetime.now(timezone.utc).isoformat(),
            "restaurants": [],
            "categories": [],
            "items": [],
            "offers": [],
        }
    )


@csrf_exempt
@require_POST
def rasviyo_quote(request):
    if not _verify_hmac(request):
        return JsonResponse({"error": "INVALID_SIGNATURE"}, status=401)
    return JsonResponse({"serviceable": True, "currency": "INR", "authoritative": True})


@csrf_exempt
@require_POST
def rasviyo_orders(request):
    if not _verify_hmac(request):
        return JsonResponse({"error": "INVALID_SIGNATURE"}, status=401)
    idem_key = request.headers.get("Idempotency-Key", "")
    # Enforce idempotency key uniqueness in your database before dispatching to POS/kitchen
    return JsonResponse(
        {
            "externalOrderId": f"DJ-ORD-{int(time.time() * 1000)}",
            "idempotencyKey": idem_key,
            "status": "ORDER_PLACED",
            "orderSource": "RASVIYO",
        },
        status=201,
    )


@require_GET
def rasviyo_order_status(request, external_order_id: str):
    if not _verify_hmac(request):
        return JsonResponse({"error": "INVALID_SIGNATURE"}, status=401)
    return JsonResponse({"externalOrderId": external_order_id, "status": "PREPARING", "updatedAt": datetime.now(timezone.utc).isoformat()})


@csrf_exempt
@require_POST
def rasviyo_order_cancel(request, external_order_id: str):
    if not _verify_hmac(request):
        return JsonResponse({"error": "INVALID_SIGNATURE"}, status=401)
    return JsonResponse({"externalOrderId": external_order_id, "cancelled": True, "status": "CANCELLED"})
