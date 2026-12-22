/* global L */
// Rasviyo Intelligent Live Maps, GPS Tracking & Super Admin Operations Module
(function () {
  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function makeIcon(emoji, bg, border) {
    if (!window.L) return null;
    return L.divIcon({
      className: 'rasviyo-map-pin',
      html: `<div style="width:34px;height:34px;border-radius:50%;background:${bg};border:2.5px solid ${border};display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:0 3px 10px rgba(0,0,0,0.22)">${emoji}</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
  }

  function initLeafletMap(containerId, center, zoom) {
    const el = document.getElementById(containerId);
    if (!el) return null;
    if (!window.L) {
      el.innerHTML = `<div style="padding:24px;text-align:center;color:#9a3412;background:#fff7ed;border-radius:12px;border:1px dashed #fdba74">
        <strong>Interactive Map Coordinates</strong><br/>
        Center: ${center[0].toFixed(5)}, ${center[1].toFixed(5)} (Offline tile fallback active)
      </div>`;
      return null;
    }
    const map = L.map(el, { zoomControl: true }).setView(center, zoom || 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap · Rasviyo Location Engine',
    }).addTo(map);
    setTimeout(() => map.invalidateSize(), 120);
    return map;
  }

  let opsMapInstance = null;
  let opsRefreshTimer = null;
  let activeSubTab = 'dispatch';

  async function renderLiveOpsMap(root, api, showToast) {
    if (opsRefreshTimer) {
      clearInterval(opsRefreshTimer);
      opsRefreshTimer = null;
    }
    if (opsMapInstance) {
      try { opsMapInstance.remove(); } catch (_) {}
      opsMapInstance = null;
    }

    let data;
    try {
      data = await api('/ops/live-map');
    } catch (err) {
      root.innerHTML = `<div class="empty">Unable to load Live Operations Map: ${esc(err.message)}</div>`;
      return;
    }

    const s = data.summary || {};
    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>Rasviyo Live Operations Map &amp; Dispatch</h2>
          <p class="muted" style="margin:4px 0 0">Real-time restaurants, online riders, active delivery routes, service zones, exceptions &amp; universal map providers.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button class="btn secondary" id="opsMapRefreshBtn">Refresh Now</button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin-bottom:16px">
        <div class="card" style="padding:12px"><div class="muted" style="font-size:11px">ACTIVE RESTAURANTS</div><div style="font-size:24px;font-weight:800;color:#c2410c">${s.activeRestaurants ?? 0}</div></div>
        <div class="card" style="padding:12px"><div class="muted" style="font-size:11px">ONLINE RIDERS</div><div style="font-size:24px;font-weight:800;color:#15803d">${s.onlineRiders ?? 0} <span style="font-size:12px;font-weight:600">(${s.availableRiders ?? 0} free · ${s.busyRiders ?? 0} busy)</span></div></div>
        <div class="card" style="padding:12px"><div class="muted" style="font-size:11px">ACTIVE DELIVERIES</div><div style="font-size:24px;font-weight:800;color:#0369a1">${s.activeDeliveries ?? 0}</div></div>
        <div class="card" style="padding:12px"><div class="muted" style="font-size:11px">PENDING ASSIGN</div><div style="font-size:24px;font-weight:800;color:#b45309">${s.pendingAssignments ?? 0}</div></div>
        <div class="card" style="padding:12px"><div class="muted" style="font-size:11px">DELAYED / EXCEPTIONS</div><div style="font-size:24px;font-weight:800;color:#b91c1c">${(s.delayedOrders ?? 0) + (s.openExceptions ?? 0)}</div></div>
      </div>

      <div class="card" style="padding:0;overflow:hidden;margin-bottom:18px;border:1px solid #fed7aa">
        <div id="rasviyoOpsLeafletMap" style="height:410px;width:100%;background:#fff7ed"></div>
        <div style="padding:10px 14px;background:#fff7ed;border-top:1px solid #fed7aa;display:flex;gap:14px;flex-wrap:wrap;font-size:12px">
          <span>🍽️ Active Restaurant (${data.restaurants.length})</span>
          <span>🛵 Online Rider (${data.riders.filter((r) => r.online).length})</span>
          <span>📍 Customer Drop-off</span>
          <span style="color:#ea580c;font-weight:700">━━ Active Route Polyline</span>
          <span style="color:#0284c7">◯ Service Zone</span>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <button class="btn ${activeSubTab === 'dispatch' ? '' : 'secondary'} ops-subtab" data-tab="dispatch">Dispatch &amp; Active Deliveries (${data.activeDeliveries.length})</button>
        <button class="btn ${activeSubTab === 'zones' ? '' : 'secondary'} ops-subtab" data-tab="zones">Delivery Zones (${data.zones.length})</button>
        <button class="btn ${activeSubTab === 'fees' ? '' : 'secondary'} ops-subtab" data-tab="fees">Delivery Fee Rules</button>
        <button class="btn ${activeSubTab === 'exceptions' ? '' : 'secondary'} ops-subtab" data-tab="exceptions">Exceptions (${data.exceptions.length})</button>
        <button class="btn ${activeSubTab === 'providers' ? '' : 'secondary'} ops-subtab" data-tab="providers">Map Providers (${data.mapProviders.length})</button>
      </div>

      <div id="opsLiveSubPanel"></div>
    `;

    // Initialize interactive Leaflet map
    const defaultCenter = data.restaurants[0]
      ? [data.restaurants[0].lat, data.restaurants[0].lng]
      : [26.2124, 78.1772];
    const map = initLeafletMap('rasviyoOpsLeafletMap', defaultCenter, 13);
    opsMapInstance = map;

    if (map && window.L) {
      const bounds = [];
      // Service zones
      (data.zones || []).forEach((z) => {
        if (z.zoneType === 'POLYGON' && Array.isArray(z.polygon) && z.polygon.length >= 3) {
          L.polygon(
            z.polygon.map((p) => [p.lat, p.lng]),
            { color: '#0284c7', weight: 1.5, fillColor: '#38bdf8', fillOpacity: 0.08 }
          )
            .bindPopup(`<strong>${esc(z.name)}</strong><br/>${esc(z.city)} · Polygon Zone`)
            .addTo(map);
        } else {
          L.circle([z.centerLat, z.centerLng], {
            radius: (z.radiusKm || 10) * 1000,
            color: '#0284c7',
            weight: 1.2,
            fillColor: '#38bdf8',
            fillOpacity: 0.06,
          })
            .bindPopup(`<strong>${esc(z.name)}</strong><br/>Radius: ${z.radiusKm} km`)
            .addTo(map);
        }
      });

      // Restaurants
      (data.restaurants || []).forEach((r) => {
        bounds.push([r.lat, r.lng]);
        L.marker([r.lat, r.lng], { icon: makeIcon(r.isHotspot ? '🔥' : '🍽️', '#fff7ed', '#ea580c') })
          .bindPopup(
            `<strong>${esc(r.name)}</strong><br/>Mode: ${esc(r.fulfillmentMode)}<br/>Prep: ${r.prepTimeMinutes}m · Active Orders: ${r.activeOrdersCount}`
          )
          .addTo(map);
      });

      // Riders
      (data.riders || []).forEach((rd) => {
        bounds.push([rd.lat, rd.lng]);
        const bg = !rd.online ? '#f1f5f9' : rd.status === 'BUSY' ? '#fef3c7' : '#dcfce7';
        const border = !rd.online ? '#94a3b8' : rd.status === 'BUSY' ? '#d97706' : '#16a34a';
        L.marker([rd.lat, rd.lng], { icon: makeIcon('🛵', bg, border) })
          .bindPopup(
            `<strong>${esc(rd.name)}</strong> (${esc(rd.status)})<br/>${esc(rd.vehicleType)} · ${esc(rd.vehicleNumber)}<br/>GPS: ${rd.isStale ? 'Stale' : 'Fresh'} (±${Math.round(rd.accuracyMeters || 12)}m)`
          )
          .addTo(map);
      });

      // Active delivery polylines & drop-offs
      (data.activeDeliveries || []).forEach((del) => {
        if (del.dropoffLocation) {
          bounds.push([del.dropoffLocation.lat, del.dropoffLocation.lng]);
          L.marker([del.dropoffLocation.lat, del.dropoffLocation.lng], {
            icon: makeIcon('📍', '#eef2ff', '#4f46e5'),
          })
            .bindPopup(`<strong>Drop-off ${esc(del.publicRef)}</strong><br/>Status: ${esc(del.status)}<br/>ETA: ${del.etaMinMinutes}-${del.etaMaxMinutes} min`)
            .addTo(map);
        }
        if (del.currentRoute?.polyline?.length >= 2) {
          L.polyline(
            del.currentRoute.polyline.map((p) => [p.lat, p.lng]),
            { color: '#ea580c', weight: 4, opacity: 0.85 }
          ).addTo(map);
        }
      });

      if (bounds.length > 1) {
        try { map.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 }); } catch (_) {}
      }
    }

    const subRoot = document.getElementById('opsLiveSubPanel');
    await renderOpsSubPanel(subRoot, activeSubTab, data, api, showToast, () => renderLiveOpsMap(root, api, showToast));

    document.getElementById('opsMapRefreshBtn')?.addEventListener('click', () => renderLiveOpsMap(root, api, showToast));
    root.querySelectorAll('.ops-subtab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSubTab = btn.dataset.tab;
        renderLiveOpsMap(root, api, showToast);
      });
    });
  }

  async function renderOpsSubPanel(subRoot, tab, data, api, showToast, refresh) {
    if (!subRoot) return;
    if (tab === 'dispatch') {
      const list = data.activeDeliveries || [];
      const riders = data.riders || [];
      subRoot.innerHTML =
        list.length === 0
          ? `<div class="empty">No active deliveries right now. Place a customer order to inspect live routing, dispatch, and GPS tracking here.</div>`
          : `<div style="display:grid;gap:12px">
              ${list
                .map(
                  (d) => `
                <div class="card" style="padding:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <strong>${esc(d.publicRef)}</strong>
                      <span class="badge">${esc(d.status)}</span>
                      <span class="badge" style="background:#fff7ed;color:#c2410c">${esc(d.activePhase)}</span>
                      ${d.delayed ? '<span class="badge" style="background:#fee2e2;color:#991b1b">DELAYED</span>' : ''}
                    </div>
                    <div class="muted" style="font-size:13px;margin-top:4px">
                      ${esc(d.outletName)} · Rider: <strong>${esc(d.riderName || 'Unassigned')}</strong> · ETA ${d.etaMinMinutes}-${d.etaMaxMinutes} min · Remaining ${(d.remainingDistanceMeters / 1000).toFixed(2)} km
                    </div>
                  </div>
                  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                    <select class="ops-rider-select" data-delivery="${esc(d.id)}" style="padding:6px 10px;border:1px solid #d1d5db;border-radius:8px">
                      <option value="">Auto-assign best rider</option>
                      ${riders
                        .map(
                          (r) =>
                            `<option value="${esc(r.riderId)}" ${d.riderId === r.riderId ? 'selected' : ''}>${esc(r.name)} (${esc(r.status)})</option>`
                        )
                        .join('')}
                    </select>
                    <button class="btn ops-assign-btn" data-delivery="${esc(d.id)}" style="padding:6px 12px;font-size:13px">${d.riderId ? 'Reassign' : 'Assign Rider'}</button>
                  </div>
                </div>`
                )
                .join('')}
            </div>`;

      subRoot.querySelectorAll('.ops-assign-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const deliveryId = btn.dataset.delivery;
          const select = subRoot.querySelector(`.ops-rider-select[data-delivery="${CSS.escape(deliveryId)}"]`);
          const riderId = select?.value || undefined;
          btn.disabled = true;
          try {
            await api(`/ops/deliveries/${encodeURIComponent(deliveryId)}/assign`, {
              method: 'POST',
              body: { riderId, autoAccept: true },
            });
            showToast('Delivery rider assigned successfully');
            await refresh();
          } catch (err) {
            showToast(err.message || 'Assignment failed');
            btn.disabled = false;
          }
        });
      });
      return;
    }

    if (tab === 'zones') {
      subRoot.innerHTML = `
        <div class="card" style="padding:16px;margin-bottom:14px">
          <h3 style="margin:0 0 10px">Create / Update Delivery Zone</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px">
            <input id="dzCity" placeholder="City (e.g. Gwalior)" value="Gwalior" style="padding:8px;border:1px solid #d1d5db;border-radius:8px" />
            <input id="dzName" placeholder="Zone Name" style="padding:8px;border:1px solid #d1d5db;border-radius:8px" />
            <input id="dzLat" type="number" step="0.0001" placeholder="Center Lat" value="26.2124" style="padding:8px;border:1px solid #d1d5db;border-radius:8px" />
            <input id="dzLng" type="number" step="0.0001" placeholder="Center Lng" value="78.1772" style="padding:8px;border:1px solid #d1d5db;border-radius:8px" />
            <input id="dzRadius" type="number" placeholder="Radius (km)" value="10" style="padding:8px;border:1px solid #d1d5db;border-radius:8px" />
            <input id="dzBaseFee" type="number" placeholder="Base Fee (₹)" value="25" style="padding:8px;border:1px solid #d1d5db;border-radius:8px" />
          </div>
          <button class="btn" id="saveZoneBtn" style="margin-top:10px">Save Delivery Zone</button>
        </div>
        <div style="display:grid;gap:10px">
          ${(data.zones || [])
            .map(
              (z) => `<div class="card" style="padding:14px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
                <div><strong>${esc(z.name)}</strong> (${esc(z.city)}) · <span class="badge">${esc(z.zoneType)}</span></div>
                <div class="muted" style="font-size:13px">Radius ${z.radiusKm} km · Base ₹${(z.baseFeeMinor / 100).toFixed(0)} + ₹${(z.perKmFeeMinor / 100).toFixed(0)}/km · Free above ₹${(z.freeDeliveryThresholdMinor / 100).toFixed(0)}</div>
              </div>`
            )
            .join('')}
        </div>`;

      document.getElementById('saveZoneBtn')?.addEventListener('click', async () => {
        try {
          await api('/ops/delivery-zones', {
            method: 'POST',
            body: {
              city: document.getElementById('dzCity').value.trim(),
              name: document.getElementById('dzName').value.trim() || 'New Service Zone',
              centerLat: Number(document.getElementById('dzLat').value),
              centerLng: Number(document.getElementById('dzLng').value),
              radiusKm: Number(document.getElementById('dzRadius').value) || 10,
              baseFeeMinor: Math.round((Number(document.getElementById('dzBaseFee').value) || 25) * 100),
            },
          });
          showToast('Delivery zone saved');
          await refresh();
        } catch (err) {
          showToast(err.message);
        }
      });
      return;
    }

    if (tab === 'fees') {
      const rules = await api('/ops/delivery-fee-rules');
      const globalRule = rules.find((r) => r.scopeType === 'GLOBAL') || rules[0] || {};
      subRoot.innerHTML = `
        <div class="card" style="padding:16px">
          <h3 style="margin:0 0 10px">Global Delivery Fee &amp; Pricing Rules</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
            <label style="font-size:12px">Base Fee (₹)<input id="frBase" type="number" value="${Math.round((globalRule.baseFeeMinor || 2500) / 100)}" style="width:100%;padding:8px;border:1px solid #d1d5db;border-radius:8px;margin-top:4px" /></label>
            <label style="font-size:12px">Per Road-KM Fee (₹)<input id="frKm" type="number" value="${Math.round((globalRule.perKmFeeMinor || 700) / 100)}" style="width:100%;padding:8px;border:1px solid #d1d5db;border-radius:8px;margin-top:4px" /></label>
            <label style="font-size:12px">Minimum Fee (₹)<input id="frMin" type="number" value="${Math.round((globalRule.minFeeMinor || 2000) / 100)}" style="width:100%;padding:8px;border:1px solid #d1d5db;border-radius:8px;margin-top:4px" /></label>
            <label style="font-size:12px">Free Delivery Above (₹)<input id="frFree" type="number" value="${Math.round((globalRule.freeDeliveryThresholdMinor || 49900) / 100)}" style="width:100%;padding:8px;border:1px solid #d1d5db;border-radius:8px;margin-top:4px" /></label>
            <label style="font-size:12px">Scheduled Surcharge (₹)<input id="frSched" type="number" value="${Math.round((globalRule.scheduledDeliverySurchargeMinor || 1000) / 100)}" style="width:100%;padding:8px;border:1px solid #d1d5db;border-radius:8px;margin-top:4px" /></label>
          </div>
          <button class="btn" id="saveFeeRuleBtn" style="margin-top:12px">Save Fee Rules</button>
        </div>`;

      document.getElementById('saveFeeRuleBtn')?.addEventListener('click', async () => {
        try {
          await api('/ops/delivery-fee-rules', {
            method: 'PUT',
            body: {
              scopeType: 'GLOBAL',
              scopeId: 'default',
              baseFeeMinor: Math.round(Number(document.getElementById('frBase').value) * 100),
              perKmFeeMinor: Math.round(Number(document.getElementById('frKm').value) * 100),
              minFeeMinor: Math.round(Number(document.getElementById('frMin').value) * 100),
              freeDeliveryThresholdMinor: Math.round(Number(document.getElementById('frFree').value) * 100),
              scheduledDeliverySurchargeMinor: Math.round(Number(document.getElementById('frSched').value) * 100),
            },
          });
          showToast('Delivery fee rules updated');
        } catch (err) {
          showToast(err.message);
        }
      });
      return;
    }

    if (tab === 'exceptions') {
      const list = data.exceptions || [];
      subRoot.innerHTML =
        list.length === 0
          ? `<div class="empty">No open delivery exceptions. All active deliveries are healthy.</div>`
          : `<div style="display:grid;gap:10px">
              ${list
                .map(
                  (e) => `<div class="card" style="padding:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                    <div>
                      <strong>${esc(e.exceptionType)}</strong> <span class="badge">${esc(e.severity)}</span>
                      <div class="muted" style="font-size:13px;margin-top:4px">${esc(e.description)}</div>
                    </div>
                    <button class="btn secondary resolve-ex-btn" data-id="${esc(e.id)}">Mark Resolved</button>
                  </div>`
                )
                .join('')}
            </div>`;
      subRoot.querySelectorAll('.resolve-ex-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await api(`/ops/delivery-exceptions/${encodeURIComponent(btn.dataset.id)}/resolve`, {
            method: 'POST',
            body: { resolutionNote: 'Resolved from Live Ops Map' },
          });
          showToast('Exception resolved');
          await refresh();
        });
      });
      return;
    }

    if (tab === 'providers') {
      const providers = data.mapProviders || [];
      subRoot.innerHTML = `<div style="display:grid;gap:12px">
        ${providers
          .map(
            (p) => `<div class="card" style="padding:14px">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                <div>
                  <strong>${esc(p.displayName)}</strong>
                  <span class="badge" style="margin-left:6px;background:${p.enabled ? '#dcfce7' : '#f1f5f9'};color:${p.enabled ? '#166534' : '#475569'}">${p.enabled ? 'ENABLED' : 'DISABLED'}</span>
                  <span class="badge">Priority #${p.priority}</span>
                  <span class="badge">Circuit: ${esc(p.circuitState)}</span>
                </div>
                <div class="muted" style="font-size:12px">Requests: ${p.requestsCount} · Cache Hits: ${p.cacheHits} · Errors: ${p.errorsCount} · Key: ${p.hasApiKey ? 'Encrypted (AES-256-GCM)' : 'Not configured'}</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center">
                ${p.providerType !== 'OSM' ? `<input class="mp-key" data-id="${esc(p.id)}" type="password" placeholder="Enter new API key (stored encrypted)" style="padding:6px 10px;border:1px solid #d1d5db;border-radius:8px;min-width:240px" />` : ''}
                <input class="mp-prio" data-id="${esc(p.id)}" type="number" value="${p.priority}" style="width:70px;padding:6px 8px;border:1px solid #d1d5db;border-radius:8px" title="Priority" />
                <label style="font-size:12px;display:inline-flex;align-items:center;gap:4px"><input type="checkbox" class="mp-en" data-id="${esc(p.id)}" ${p.enabled ? 'checked' : ''} /> Enabled</label>
                <button class="btn mp-save-btn" data-id="${esc(p.id)}" style="padding:6px 12px;font-size:13px">Save Provider</button>
              </div>
            </div>`
          )
          .join('')}
      </div>`;

      subRoot.querySelectorAll('.mp-save-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.dataset.id;
          const keyEl = subRoot.querySelector(`.mp-key[data-id="${CSS.escape(id)}"]`);
          const prioEl = subRoot.querySelector(`.mp-prio[data-id="${CSS.escape(id)}"]`);
          const enEl = subRoot.querySelector(`.mp-en[data-id="${CSS.escape(id)}"]`);
          const body = {
            enabled: Boolean(enEl?.checked),
            priority: Number(prioEl?.value || 10),
            resetCircuit: true,
          };
          if (keyEl && keyEl.value.trim()) body.apiKey = keyEl.value.trim();
          await api(`/ops/map-providers/${encodeURIComponent(id)}`, { method: 'PUT', body });
          showToast('Map provider configuration saved securely');
          await refresh();
        });
      });
    }
  }

  /** Customer Live Order Tracking Modal with interactive Leaflet map & SSE updates */
  async function openOrderTrackingModal(orderId, api, showToast, openModal, closeModal) {
    let snap;
    try {
      snap = await api(`/orders/${encodeURIComponent(orderId)}/tracking`);
    } catch (err) {
      showToast(err.message || 'Unable to open live tracking');
      return;
    }

    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div>
          <h3 style="margin:0">Live Order Tracking · ${esc(snap.publicRef)}</h3>
          <div class="muted" style="font-size:12px">${esc(snap.restaurant?.name || '')} · Status: <strong>${esc(snap.deliveryStatus)}</strong></div>
        </div>
        <button class="btn secondary" id="closeTrackModalBtn" style="padding:6px 12px">Close</button>
      </div>

      <div id="customerTrackMap" style="height:290px;width:100%;border-radius:12px;overflow:hidden;border:1px solid #fed7aa;margin-bottom:12px"></div>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px">
        <div class="card" style="padding:10px"><div class="muted" style="font-size:11px">ESTIMATED ETA</div><strong id="trkEta">${snap.trackingActive ? `${snap.eta.minMinutes}-${snap.eta.maxMinutes} min` : 'Completed'}</strong></div>
        <div class="card" style="padding:10px"><div class="muted" style="font-size:11px">RIDER</div><strong>${esc(snap.rider?.name || 'Assigning...')}</strong></div>
        <div class="card" style="padding:10px"><div class="muted" style="font-size:11px">DELIVERY OTP</div><strong style="color:#c2410c;letter-spacing:2px">${esc(snap.deliveryOtp || '—')}</strong></div>
      </div>

      <div id="trkLiveMeta" class="muted" style="font-size:12px;margin-bottom:10px">
        ${
          !snap.trackingActive
            ? 'Live rider location sharing has ended because this delivery is complete.'
            : snap.riderLocation
              ? `Actual GPS update: ${snap.riderLocation.lat.toFixed(5)}, ${snap.riderLocation.lng.toFixed(5)} (${snap.riderLocation.isStale ? 'Stale' : 'Live'})`
              : 'Waiting for rider GPS signal...'
        }
      </div>

      <div style="max-height:130px;overflow:auto;border-top:1px solid #f1f5f9;padding-top:8px;font-size:12px">
        ${(snap.timeline || [])
          .map((t) => `<div style="padding:3px 0"><strong>${esc(t.toStatus)}</strong> · <span class="muted">${new Date(t.timestamp).toLocaleTimeString()}</span></div>`)
          .join('')}
      </div>
    `);

    const restCoord = [snap.restaurant.pickupLocation.lat, snap.restaurant.pickupLocation.lng];
    const map = initLeafletMap('customerTrackMap', restCoord, 14);
    let riderMarker = null;

    if (map && window.L) {
      const pts = [restCoord];
      L.marker(restCoord, { icon: makeIcon('🍽️', '#fff7ed', '#ea580c') })
        .bindPopup(`<strong>${esc(snap.restaurant.name)}</strong>`)
        .addTo(map);
      if (snap.customerDestination?.coordinates) {
        const drop = [snap.customerDestination.coordinates.lat, snap.customerDestination.coordinates.lng];
        pts.push(drop);
        L.marker(drop, { icon: makeIcon('🏠', '#eef2ff', '#4f46e5') })
          .bindPopup(`<strong>Your Delivery Pin</strong><br/>${esc(snap.customerDestination.addressLine1)}`)
          .addTo(map);
      }
      if (snap.riderLocation) {
        const rpt = [snap.riderLocation.lat, snap.riderLocation.lng];
        pts.push(rpt);
        riderMarker = L.marker(rpt, { icon: makeIcon('🛵', '#dcfce7', '#16a34a') })
          .bindPopup(`<strong>${esc(snap.rider?.name || 'Rider')}</strong>`)
          .addTo(map);
      }
      if (snap.route?.polyline?.length >= 2) {
        L.polyline(
          snap.route.polyline.map((p) => [p.lat, p.lng]),
          { color: '#ea580c', weight: 4 }
        ).addTo(map);
      }
      if (pts.length > 1) {
        try { map.fitBounds(pts, { padding: [25, 25], maxZoom: 15 }); } catch (_) {}
      }
    }

    const poll = snap.trackingActive
      ? setInterval(async () => {
          try {
            const fresh = await api(`/orders/${encodeURIComponent(orderId)}/tracking`);
            const metaEl = document.getElementById('trkLiveMeta');
            if (!metaEl) {
              clearInterval(poll);
              return;
            }
            if (!fresh.trackingActive) {
              metaEl.textContent = 'Live rider location sharing has ended because this delivery is complete.';
              if (riderMarker && map) map.removeLayer(riderMarker);
              clearInterval(poll);
              return;
            }
            if (fresh.riderLocation && map && window.L) {
              const nextPt = [fresh.riderLocation.lat, fresh.riderLocation.lng];
              if (riderMarker) riderMarker.setLatLng(nextPt);
              else riderMarker = L.marker(nextPt, { icon: makeIcon('🛵', '#dcfce7', '#16a34a') }).addTo(map);
              metaEl.textContent = `Actual GPS update: ${fresh.riderLocation.lat.toFixed(5)}, ${fresh.riderLocation.lng.toFixed(5)} (${fresh.riderLocation.isStale ? 'Stale' : 'Live'})`;
            }
          } catch (_) {}
        }, 5000)
      : null;

    document.getElementById('closeTrackModalBtn')?.addEventListener('click', () => {
      if (poll) clearInterval(poll);
      if (map) { try { map.remove(); } catch (_) {} }
      closeModal();
    });
  }

  /** Interactive Customer Location Picker (GPS + Autocomplete + Draggable Map Pin + Serviceability Check) */
  function openLocationPickerModal(api, showToast, openModal, closeModal, onSaved) {
    let selectedLat = 26.2124;
    let selectedLng = 78.1772;
    let selectedAddr = 'City Centre, Gwalior';

    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <h3 style="margin:0">Set Delivery Location &amp; Map Pin</h3>
        <button class="btn secondary" id="closeLocPickerBtn" style="padding:6px 12px">Close</button>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
        <input id="locSearchInput" type="search" placeholder="Search area, locality, PIN code..." style="flex:1;padding:8px 12px;border:1px solid #d1d5db;border-radius:8px;min-width:200px" />
        <button class="btn secondary" id="detectGpsBtn">Detect My GPS</button>
      </div>
      <div id="locSuggestions" style="margin-bottom:8px;display:grid;gap:4px"></div>
      <div id="locPickerMap" style="height:240px;width:100%;border-radius:12px;overflow:hidden;border:1px solid #fed7aa;margin-bottom:10px"></div>
      <div id="locZoneBanner" style="font-size:12px;padding:8px 10px;border-radius:8px;background:#f0fdf4;color:#166534;margin-bottom:10px">Drag or click the map pin to set your exact entrance drop-off location.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
        <select id="locLabel" style="padding:8px;border:1px solid #d1d5db;border-radius:8px">
          <option value="Home">Home</option>
          <option value="Work">Work</option>
          <option value="Other">Other</option>
        </select>
        <input id="locApt" placeholder="House / Flat / Floor" style="padding:8px;border:1px solid #d1d5db;border-radius:8px" />
        <input id="locLine1" value="${esc(selectedAddr)}" placeholder="Street / Area address" style="grid-column:1/-1;padding:8px;border:1px solid #d1d5db;border-radius:8px" />
        <input id="locLandmark" placeholder="Landmark (optional)" style="padding:8px;border:1px solid #d1d5db;border-radius:8px" />
        <input id="locInstr" placeholder="Delivery instructions" style="padding:8px;border:1px solid #d1d5db;border-radius:8px" />
      </div>
      <button class="btn" id="saveLocAddressBtn" style="width:100%">Confirm &amp; Save Delivery Address</button>
    `);

    const map = initLeafletMap('locPickerMap', [selectedLat, selectedLng], 14);
    let pin = map && window.L ? L.marker([selectedLat, selectedLng], { draggable: true }).addTo(map) : null;

    async function updatePin(lat, lng) {
      selectedLat = lat;
      selectedLng = lng;
      if (pin) pin.setLatLng([lat, lng]);
      if (map) map.panTo([lat, lng]);
      try {
        const res = await api(`/location/reverse?lat=${lat}&lng=${lng}`);
        selectedAddr = res.formattedAddress || selectedAddr;
        const line1El = document.getElementById('locLine1');
        if (line1El) line1El.value = selectedAddr;
        const banner = document.getElementById('locZoneBanner');
        if (banner) {
          banner.style.background = res.serviceable ? '#f0fdf4' : '#fef2f2';
          banner.style.color = res.serviceable ? '#166534' : '#991b1b';
          banner.textContent = res.serviceable
            ? `Serviceable zone: ${res.zone?.name || res.city || 'Active'} (${lat.toFixed(5)}, ${lng.toFixed(5)})`
            : `Outside active delivery zone (${lat.toFixed(5)}, ${lng.toFixed(5)}). Move pin into a serviceable city area.`;
        }
      } catch (_) {}
    }

    if (map) {
      map.on('click', (e) => updatePin(e.latlng.lat, e.latlng.lng));
      if (pin) pin.on('dragend', () => { const ll = pin.getLatLng(); updatePin(ll.lat, ll.lng); });
    }

    document.getElementById('detectGpsBtn')?.addEventListener('click', () => {
      if (!navigator.geolocation) {
        showToast('GPS is unavailable in this browser. Search or click the map pin instead.');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => updatePin(pos.coords.latitude, pos.coords.longitude),
        () => showToast('Location permission denied. You can search your address or place the pin manually.'),
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });

    document.getElementById('locSearchInput')?.addEventListener('input', async (e) => {
      const q = e.target.value.trim();
      const box = document.getElementById('locSuggestions');
      if (!box) return;
      if (q.length < 2) { box.innerHTML = ''; return; }
      try {
        const res = await api(`/location/autocomplete?q=${encodeURIComponent(q)}`);
        box.innerHTML = (res.suggestions || [])
          .slice(0, 5)
          .map(
            (sg) =>
              `<button type="button" class="btn secondary loc-sg-btn" data-lat="${sg.lat}" data-lng="${sg.lng}" style="text-align:left;padding:6px 10px;font-size:12px">${esc(sg.label)}</button>`
          )
          .join('');
        box.querySelectorAll('.loc-sg-btn').forEach((b) => {
          b.addEventListener('click', () => {
            updatePin(Number(b.dataset.lat), Number(b.dataset.lng));
            box.innerHTML = '';
          });
        });
      } catch (_) {}
    });

    document.getElementById('saveLocAddressBtn')?.addEventListener('click', async () => {
      try {
        const line1 = document.getElementById('locLine1').value.trim();
        const saved = await api('/me/addresses', {
          method: 'POST',
          body: {
            label: document.getElementById('locLabel').value,
            line1: line1.length >= 4 ? line1 : 'Pinned Delivery Location',
            apartmentGate: document.getElementById('locApt').value.trim() || undefined,
            landmark: document.getElementById('locLandmark').value.trim() || undefined,
            instructions: document.getElementById('locInstr').value.trim() || undefined,
            lat: selectedLat,
            lng: selectedLng,
          },
        });
        showToast('Delivery location saved with verified GPS pin');
        if (map) { try { map.remove(); } catch (_) {} }
        closeModal();
        if (onSaved) onSaved(saved);
      } catch (err) {
        showToast(err.message || 'Unable to save address');
      }
    });

    document.getElementById('closeLocPickerBtn')?.addEventListener('click', () => {
      if (map) { try { map.remove(); } catch (_) {} }
      closeModal();
    });
  }

  window.RasviyoLiveMaps = {
    renderLiveOpsMap,
    openOrderTrackingModal,
    openLocationPickerModal,
  };
})();
