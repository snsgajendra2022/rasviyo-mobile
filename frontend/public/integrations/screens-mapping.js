/* ==================== PLATFORM INTEGRATIONS: SCREENS 11–20 (MAPPING, GLOBAL GEO, SYNC, ORDERS, PAYMENTS, DELIVERY) ==================== */
(function () {
  const { api, esc, money, toast, registerScreens } = window.KKIntegrations;

  registerScreens({
    // SCREEN 11: FIELD MAPPING
    async 'field-mapping'(el, ctx) {
      const rules = await api(`/admin/integrations/field-mappings?platformId=${encodeURIComponent(ctx.selectedPlatformId)}`);
      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <h3 style="margin-top:0">Field Mapping Rules (${rules.length})</h3>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Entity</th><th>Source Field</th><th>Target Field</th><th>Transform</th><th>Required</th></tr></thead>
              <tbody>
                ${rules
                  .map(
                    (r) =>
                      `<tr><td><span class="badge neutral">${esc(r.entityType)}</span></td><td><code>${esc(r.sourceField)}</code></td><td><code>${esc(r.targetField)}</code></td><td>${esc(r.transform)}</td><td>${r.required ? 'Yes' : 'No'}</td></tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card card-pad">
          <h3 style="margin-top:0">Add Field Mapping Rule</h3>
          <div class="pi-form-grid">
            <div class="field">
              <label>Entity Type</label>
              <select id="fmEntity"><option>RESTAURANT</option><option>MENU_ITEM</option><option>CATEGORY</option><option>ORDER</option><option>PRICE</option></select>
            </div>
            <div class="field"><label>Source Field</label><input id="fmSrc" placeholder="e.g. ext_price_rupees" /></div>
            <div class="field"><label>Target Field</label><input id="fmTgt" placeholder="e.g. discountedPriceMinor" /></div>
            <div class="field">
              <label>Transform</label>
              <select id="fmTx"><option>DIRECT</option><option>MINOR_UNITS_X100</option><option>UPPERCASE</option><option>DIET_ENUM</option><option>STATUS_ENUM</option></select>
            </div>
          </div>
          <button class="btn" id="addFmBtn">Save Mapping Rule</button>
        </div>
      `;
      document.getElementById('addFmBtn').onclick = async () => {
        try {
          await api('/admin/integrations/field-mappings', {
            method: 'POST',
            body: {
              platformId: ctx.selectedPlatformId,
              entityType: document.getElementById('fmEntity').value,
              sourceField: document.getElementById('fmSrc').value,
              targetField: document.getElementById('fmTgt').value,
              transform: document.getElementById('fmTx').value,
            },
          });
          toast('Field mapping saved');
          ctx.reload();
        } catch (e) {
          toast(e.message);
        }
      };
    },

    // SCREEN 12: RESTAURANT MAPPING (Universal Master + Duplicate Detection + Manual Approval)
    async 'restaurant-mapping'(el, ctx) {
      const data = await api('/admin/master/restaurants');
      const pName = (id) => ctx.platforms.find((p) => p.id === id)?.name || id;
      const mName = (id) => data.masters.find((m) => m.id === id)?.name || id;
      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <h3 style="margin-top:0">Universal Restaurant Master (${data.masters.length} brands · ${data.branches.length} branches)</h3>
          <p class="muted">Duplicate detection evaluates verified business ID (FSSAI/GSTIN), GPS proximity, address, and name. Similar names alone are NEVER auto-merged.</p>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Global Master</th><th>Verified ID</th><th>Cuisines</th><th>Rating</th><th>Status</th></tr></thead>
              <tbody>
                ${data.masters
                  .map(
                    (m) =>
                      `<tr><td><strong>${esc(m.name)}</strong><div class="muted" style="font-size:11px">${esc(m.id)}</div></td><td><code>${esc(m.verifiedBusinessId)}</code></td><td>${esc(m.cuisines.join(', '))}</td><td>★ ${m.rating} (${m.ratingCount})</td><td><span class="badge success">${esc(m.verificationStatus)}</span></td></tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card card-pad">
          <h3 style="margin-top:0">Platform Restaurant Mappings &amp; Duplicate Review Queue</h3>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Platform</th><th>External ID</th><th>Candidate Master</th><th>Confidence &amp; Signals</th><th>Status</th><th>Decision</th></tr></thead>
              <tbody>
                ${data.mappings
                  .map(
                    (mp) => `
                  <tr>
                    <td>${esc(pName(mp.platformId))}</td>
                    <td><code>${esc(mp.externalRestaurantId)}</code></td>
                    <td><strong>${esc(mName(mp.restaurantMasterId))}</strong></td>
                    <td><strong>${mp.matchConfidence}%</strong><div class="muted" style="font-size:11px">${esc(mp.matchSignals.join(', '))}</div></td>
                    <td><span class="badge ${mp.status === 'APPROVED' ? 'success' : mp.status === 'PENDING_MANUAL_REVIEW' ? 'warning' : 'danger'}">${esc(mp.status)}</span></td>
                    <td>
                      ${
                        mp.status === 'PENDING_MANUAL_REVIEW'
                          ? `<button class="btn sm dec-map" data-id="${mp.id}" data-d="APPROVED">Approve</button>
                             <button class="btn danger sm dec-map" data-id="${mp.id}" data-d="REJECTED">Reject</button>`
                          : '—'
                      }
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      el.querySelectorAll('.dec-map').forEach((b) => {
        b.onclick = async () => {
          try {
            await api(`/admin/master/restaurant-mappings/${b.dataset.id}/decision`, {
              method: 'POST',
              body: { decision: b.dataset.d },
            });
            toast(`Mapping ${b.dataset.d}`);
            ctx.reload();
          } catch (e) {
            toast(e.message);
          }
        };
      });
    },

    // SCREEN 13: MENU MAPPING
    async 'menu-mapping'(el, ctx) {
      const cat = await api('/admin/master/catalog');
      el.innerHTML = `
        <div class="card card-pad">
          <div class="row" style="margin-bottom:12px">
            <div>
              <h3 style="margin:0">Universal Food Catalog &amp; Platform Menu Offers</h3>
              <p class="muted" style="margin:2px 0 0">${cat.foodItems.length} universal items · ${cat.offers.length} platform-specific offers (never merged into misleading single price).</p>
            </div>
            <button class="btn sm" id="syncMenuNow">Run Menu Sync</button>
          </div>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Universal Item</th><th>Diet</th><th>Platform Offer</th><th>Model</th><th>Base</th><th>Discounted</th><th>Delivery</th><th>Status</th></tr></thead>
              <tbody>
                ${cat.offers
                  .map((o) => {
                    const item = cat.foodItems.find((fi) => fi.id === o.foodItemId);
                    return `
                      <tr>
                        <td><strong>${esc(item?.name || o.foodItemId)}</strong><div class="muted" style="font-size:11px">Ext: ${esc(o.externalFoodItemId)}</div></td>
                        <td><span class="badge ${item?.dietLabel === 'VEG' ? 'success' : 'danger'}">${esc(item?.dietLabel || 'VEG')}</span></td>
                        <td>${esc(o.platformName)}</td>
                        <td><span class="badge info">${esc(o.orderingModel)}</span></td>
                        <td>${money(o.basePriceMinor)}</td>
                        <td><strong>${money(o.discountedPriceMinor)}</strong></td>
                        <td>${money(o.deliveryChargeMinor)}</td>
                        <td><span class="badge ${o.available ? 'success' : 'danger'}">${o.available ? 'Available' : 'Out of Stock'}</span></td>
                      </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('syncMenuNow').onclick = async () => {
        const job = await api('/admin/integrations/sync/trigger', {
          method: 'POST',
          body: { platformId: ctx.selectedPlatformId, syncType: 'MENU' },
        });
        toast(job.summary);
        ctx.reload();
      };
    },

    // SCREEN 14: CATEGORY MAPPING (20 Master Categories + Suggested + Unmapped + Custom Creation)
    async 'category-mapping'(el, ctx) {
      const cat = await api('/admin/master/catalog');
      const unmappedCount = cat.categoryMappings.filter((c) => c.status !== 'APPROVED').length;
      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <div class="row" style="margin-bottom:10px">
            <h3 style="margin:0">Master Food Categories (${cat.categories.length})</h3>
            <div style="display:flex;gap:8px">
              <input id="newCatName" placeholder="Create custom category..." style="padding:7px 10px;border:1px solid var(--line);border-radius:8px" />
              <button class="btn sm" id="addCatBtn">Add Category</button>
            </div>
          </div>
          <div class="chips">
            ${cat.categories.map((c) => `<span class="badge neutral">${esc(c.name)}</span>`).join('')}
          </div>
        </div>

        <div class="card card-pad">
          <h3 style="margin-top:0">External Category Mappings (${unmappedCount} needing review/approval)</h3>
          <p class="muted">Original source classification is always preserved alongside the internal master mapping.</p>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>External Category</th><th>Source Classification</th><th>Status</th><th>Master Category</th><th>Action</th></tr></thead>
              <tbody>
                ${cat.categoryMappings
                  .map(
                    (cm) => `
                  <tr>
                    <td><strong>${esc(cm.externalCategoryName)}</strong></td>
                    <td>${esc(cm.sourceClassification)}</td>
                    <td><span class="badge ${cm.status === 'APPROVED' ? 'success' : cm.status === 'SUGGESTED' ? 'warning' : 'danger'}">${esc(cm.status)}</span></td>
                    <td>
                      <select class="cm-sel" data-id="${cm.id}">
                        <option value="">-- Select Master Category --</option>
                        ${cat.categories
                          .map(
                            (mc) =>
                              `<option value="${mc.id}" ${(cm.masterCategoryId || cm.suggestedMasterCategoryId) === mc.id ? 'selected' : ''}>${esc(mc.name)}</option>`
                          )
                          .join('')}
                      </select>
                    </td>
                    <td><button class="btn sm approve-cm" data-id="${cm.id}">Approve Mapping</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('addCatBtn').onclick = async () => {
        try {
          await api('/admin/master/categories', { method: 'POST', body: { name: document.getElementById('newCatName').value } });
          toast('Custom category created');
          ctx.reload();
        } catch (e) {
          toast(e.message);
        }
      };
      el.querySelectorAll('.approve-cm').forEach((b) => {
        b.onclick = async () => {
          const sel = el.querySelector(`.cm-sel[data-id="${b.dataset.id}"]`);
          try {
            await api(`/admin/master/category-mappings/${b.dataset.id}`, {
              method: 'PATCH',
              body: { masterCategoryId: sel.value },
            });
            toast('Category mapping approved');
            ctx.reload();
          } catch (e) {
            toast(e.message);
          }
        };
      });
    },

    // SCREEN 15: LOCATION MAPPING & GLOBAL GEOGRAPHICAL HIERARCHY
    async 'location-mapping'(el, ctx) {
      const geo = await api('/admin/geo/hierarchy');
      const curMap = geo.platformLocationMappings.find((m) => m.platformId === ctx.selectedPlatformId);
      const selectedCityIds = new Set(curMap?.cityIds || []);
      const selectedPins = (curMap?.pinCodes || []).join(', ');

      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <h3 style="margin-top:0">Platform Geographical Coverage — ${esc(ctx.platforms.find((p) => p.id === ctx.selectedPlatformId)?.name)}</h3>
          <p class="muted">Configure exact cities &amp; PIN codes where this platform operates. Country selection alone is never treated as deliverable.</p>
          <div class="chips" style="margin-bottom:12px">
            ${geo.cities
              .map(
                (c) =>
                  `<label class="pi-check"><input type="checkbox" class="cov-city" value="${c.id}" ${selectedCityIds.has(c.id) ? 'checked' : ''} /> ${esc(c.name)} (${esc(c.tier)})</label>`
              )
              .join('')}
          </div>
          <div class="field"><label>Supported PIN Codes (comma-separated)</label><input id="covPins" value="${esc(selectedPins)}" /></div>
          <button class="btn" id="saveCovBtn">Save Platform Coverage</button>
        </div>

        <div class="card card-pad" style="margin-bottom:14px">
          <h3 style="margin-top:0">Global Hierarchy Control (Country → State → District → City → Locality → PIN → Zone)</h3>
          <p class="muted">Activate or deactivate marketplace services at any level without separate app installations.</p>
          <div class="grid">
            <div>
              <h4>Countries (${geo.countries.length})</h4>
              ${geo.countries
                .map(
                  (c) =>
                    `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span><strong>${esc(c.name)}</strong> (${esc(c.code)} · ${esc(c.currencySymbol)} · ${esc(c.taxLabel)})</span><button class="btn secondary sm geo-tog" data-lvl="country" data-id="${c.id}" data-act="${!c.active}">${c.active ? 'Active ✓' : 'Inactive'}</button></div>`
                )
                .join('')}
            </div>
            <div>
              <h4>Priority Cities (${geo.cities.length}) · States/UTs (${geo.states.length})</h4>
              <div style="max-height:240px;overflow:auto">
                ${geo.cities
                  .map(
                    (c) =>
                      `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span><strong>${esc(c.name)}</strong> <span class="muted">(${c.activeDeliveryPartners} riders)</span></span><button class="btn secondary sm geo-tog" data-lvl="city" data-id="${c.id}" data-act="${!c.active}">${c.active ? 'Active ✓' : 'Paused'}</button></div>`
                  )
                  .join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="card card-pad">
          <h3 style="margin-top:0">Add New Operational City &amp; PIN Code (Zero Code Changes)</h3>
          <div class="pi-form-grid">
            <div class="field">
              <label>State / UT (All 36 Indian States &amp; UTs)</label>
              <select id="ncState">${geo.states.map((s) => `<option value="${s.id}">${esc(s.name)} (${esc(s.code)})</option>`).join('')}</select>
            </div>
            <div class="field"><label>District Name</label><input id="ncDist" placeholder="e.g. Sagar" /></div>
            <div class="field"><label>City / Town Name</label><input id="ncName" placeholder="e.g. Sagar" /></div>
            <div class="field"><label>Locality Name</label><input id="ncLoc" placeholder="e.g. Civil Lines" /></div>
            <div class="field"><label>PIN Code</label><input id="ncPin" placeholder="470001" /></div>
            <div class="field"><label>Latitude</label><input id="ncLat" type="number" step="0.0001" value="23.8388" /></div>
            <div class="field"><label>Longitude</label><input id="ncLng" type="number" step="0.0001" value="78.7378" /></div>
          </div>
          <button class="btn" id="addCityBtn">Add City &amp; PIN Code</button>
        </div>
      `;

      document.getElementById('saveCovBtn').onclick = async () => {
        const cityIds = [...document.querySelectorAll('.cov-city:checked')].map((i) => i.value);
        const pinCodes = document.getElementById('covPins').value.split(',').map((s) => s.trim()).filter(Boolean);
        await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}/location-mapping`, {
          method: 'PUT',
          body: { cityIds, pinCodes },
        });
        toast(`Saved coverage (${cityIds.length} cities, ${pinCodes.length} PINs)`);
        ctx.reload();
      };

      el.querySelectorAll('.geo-tog').forEach((b) => {
        b.onclick = async () => {
          await api(`/admin/geo/${b.dataset.lvl}/${b.dataset.id}/toggle`, {
            method: 'PATCH',
            body: { active: b.dataset.act === 'true' },
          });
          toast('Geographical status updated');
          ctx.reload();
        };
      });

      document.getElementById('addCityBtn').onclick = async () => {
        try {
          await api('/admin/geo/cities', {
            method: 'POST',
            body: {
              stateId: document.getElementById('ncState').value,
              districtName: document.getElementById('ncDist').value,
              name: document.getElementById('ncName').value,
              localityName: document.getElementById('ncLoc').value,
              pinCode: document.getElementById('ncPin').value,
              lat: Number(document.getElementById('ncLat').value),
              lng: Number(document.getElementById('ncLng').value),
            },
          });
          toast('City added to geographical hierarchy');
          ctx.reload();
        } catch (e) {
          toast(e.message);
        }
      };
    },

    // SCREEN 16: PRICE SYNCHRONIZATION
    async 'price-sync'(el, ctx) {
      const cat = await api('/admin/master/catalog');
      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <div class="row" style="margin-bottom:12px">
            <h3 style="margin:0">Platform Offer Pricing &amp; Multi-Platform Comparison</h3>
            <button class="btn sm" id="syncPriceBtn">Run Price-Only Sync</button>
          </div>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Offer</th><th>Platform</th><th>Item Price</th><th>Delivery</th><th>Update Price (₹)</th></tr></thead>
              <tbody>
                ${cat.offers
                  .map(
                    (o) => `
                  <tr>
                    <td><strong>${esc(cat.foodItems.find((f) => f.id === o.foodItemId)?.name || o.foodItemId)}</strong></td>
                    <td>${esc(o.platformName)}</td>
                    <td><strong>${money(o.discountedPriceMinor)}</strong></td>
                    <td>${money(o.deliveryChargeMinor)}</td>
                    <td>
                      <div style="display:flex;gap:6px">
                        <input type="number" class="pr-inp" data-id="${o.id}" value="${(o.discountedPriceMinor / 100).toFixed(0)}" style="width:80px;padding:4px 8px;border:1px solid var(--line);border-radius:6px" />
                        <button class="btn secondary sm save-pr" data-id="${o.id}">Update</button>
                      </div>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card card-pad">
          <h3 style="margin-top:0">Recent Price History (${cat.priceHistory.length})</h3>
          ${cat.priceHistory
            .slice(0, 12)
            .map((h) => `<p class="muted" style="margin:4px 0">Offer <code>${esc(h.offerId)}</code>: ${money(h.oldPriceMinor)} → <strong>${money(h.newPriceMinor)}</strong> (${new Date(h.recordedAt).toLocaleString()})</p>`)
            .join('')}
        </div>
      `;
      document.getElementById('syncPriceBtn').onclick = async () => {
        const job = await api('/admin/integrations/sync/trigger', {
          method: 'POST',
          body: { platformId: ctx.selectedPlatformId, syncType: 'PRICE_ONLY' },
        });
        toast(job.summary);
        ctx.reload();
      };
      el.querySelectorAll('.save-pr').forEach((b) => {
        b.onclick = async () => {
          const val = Number(el.querySelector(`.pr-inp[data-id="${b.dataset.id}"]`).value);
          await api(`/admin/master/offers/${b.dataset.id}`, { method: 'PATCH', body: { discountedPriceMinor: Math.round(val * 100) } });
          toast('Price updated and history logged');
          ctx.reload();
        };
      });
    },

    // SCREEN 17: INVENTORY SYNCHRONIZATION
    async 'inventory-sync'(el, ctx) {
      const cat = await api('/admin/master/catalog');
      el.innerHTML = `
        <div class="card card-pad">
          <div class="row" style="margin-bottom:12px">
            <h3 style="margin:0">Live Availability &amp; Inventory Synchronization</h3>
            <button class="btn sm" id="syncAvailBtn">Run Availability Sync</button>
          </div>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Food Item</th><th>Platform</th><th>Source Status</th><th>Toggle Availability</th></tr></thead>
              <tbody>
                ${cat.offers
                  .map(
                    (o) => `
                  <tr>
                    <td><strong>${esc(cat.foodItems.find((f) => f.id === o.foodItemId)?.name || o.foodItemId)}</strong></td>
                    <td>${esc(o.platformName)}</td>
                    <td><span class="badge ${o.available ? 'success' : 'danger'}">${o.available ? 'IN STOCK' : 'OUT OF STOCK'}</span></td>
                    <td><button class="btn secondary sm tog-av" data-id="${o.id}" data-next="${!o.available}">${o.available ? 'Mark Out of Stock' : 'Mark In Stock'}</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('syncAvailBtn').onclick = async () => {
        const job = await api('/admin/integrations/sync/trigger', {
          method: 'POST',
          body: { platformId: ctx.selectedPlatformId, syncType: 'AVAILABILITY_ONLY' },
        });
        toast(job.summary);
        ctx.reload();
      };
      el.querySelectorAll('.tog-av').forEach((b) => {
        b.onclick = async () => {
          await api(`/admin/master/offers/${b.dataset.id}`, { method: 'PATCH', body: { available: b.dataset.next === 'true' } });
          toast('Availability updated');
          ctx.reload();
        };
      });
    },

    // SCREEN 18: ORDER SYNCHRONIZATION & UNIVERSAL ORDER ROUTING
    async 'order-sync'(el, ctx) {
      const [ordData, cat] = await Promise.all([api('/admin/orders'), api('/admin/master/catalog')]);
      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <h3 style="margin-top:0">Test Universal Order Router (Models A–E)</h3>
          <div class="pi-form-grid">
            <div class="field">
              <label>Select Platform Offer</label>
              <select id="roOffer">
                ${cat.offers.map((o) => `<option value="${o.id}">${esc(o.platformName)} · ${esc(o.orderingModel)} · ${money(o.discountedPriceMinor)}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label>Customer PIN Code</label><input id="roPin" value="474011" /></div>
            <div class="field"><label>Quantity</label><input id="roQty" type="number" value="1" min="1" /></div>
            <div class="field">
              <label>Payment</label>
              <select id="roPay"><option>UPI</option><option>CARD</option><option>COD</option></select>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn sm" id="routeOrdBtn">Route Order Live</button>
            <button class="btn secondary sm" id="routeFailBtn">Simulate Post-Payment Failure Recovery</button>
          </div>
        </div>

        <div class="card card-pad">
          <h3 style="margin-top:0">Universal Orders (${ordData.orders.length}) · Referrals (${ordData.referrals.length})</h3>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Ref</th><th>Platform &amp; Model</th><th>Restaurant</th><th>KK Status / External</th><th>Total</th><th>Commission</th><th>Action</th></tr></thead>
              <tbody>
                ${ordData.orders
                  .map(
                    (o) => `
                  <tr>
                    <td><strong>${esc(o.publicRef)}</strong><div class="muted" style="font-size:11px">Ext: ${esc(o.externalOrderId || '—')}</div></td>
                    <td>${esc(o.platformName)}<div class="muted" style="font-size:11px">${esc(o.orderingModel)}</div></td>
                    <td>${esc(o.restaurantName)}<div class="muted" style="font-size:11px">PIN ${esc(o.pinCode)}</div></td>
                    <td><span class="badge info">${esc(o.status)}</span><div class="muted" style="font-size:11px">Ext: ${esc(o.externalStatus || '—')}</div></td>
                    <td><strong>${money(o.totalMinor)}</strong></td>
                    <td>${money(o.commissionMinor)}</td>
                    <td><button class="btn secondary sm sync-ord" data-id="${o.id}">Advance Status</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      const submitRoute = async (simulateUpstreamFailure) => {
        try {
          const res = await api('/marketplace/orders', {
            method: 'POST',
            idempotencyKey: `ui_ord_${Date.now()}`,
            body: {
              offerId: document.getElementById('roOffer').value,
              pinCode: document.getElementById('roPin').value,
              quantity: Number(document.getElementById('roQty').value || 1),
              paymentMethod: document.getElementById('roPay').value,
              simulateUpstreamFailure,
            },
          });
          if (res.kind === 'REFERRAL') {
            toast(`Referral checkout issued: ${res.referral.referralUrl}`);
          } else {
            toast(`Order ${res.order.publicRef} -> ${res.order.status}`);
          }
          ctx.reload();
        } catch (e) {
          toast(e.message);
        }
      };

      document.getElementById('routeOrdBtn').onclick = () => submitRoute(false);
      document.getElementById('routeFailBtn').onclick = () => submitRoute(true);
      el.querySelectorAll('.sync-ord').forEach((b) => {
        b.onclick = async () => {
          await api(`/admin/orders/${b.dataset.id}/sync-status`, {
            method: 'POST',
            body: { externalStatus: 'DELIVERED', note: 'Super Admin status sync' },
          });
          toast('Order status synchronized');
          ctx.reload();
        };
      });
    },

    // SCREEN 19: PAYMENT SYNCHRONIZATION
    async 'payment-sync'(el) {
      const ordData = await api('/admin/orders');
      const captured = ordData.orders.filter((o) => o.paymentState === 'CAPTURED').reduce((s, o) => s + o.totalMinor, 0);
      const refunded = ordData.orders.reduce((s, o) => s + o.refundedMinor, 0);
      const restPayable = ordData.orders.reduce((s, o) => s + o.restaurantPayableMinor, 0);
      const comm = ordData.orders.reduce((s, o) => s + o.commissionMinor, 0);
      el.innerHTML = `
        <div class="kpi-grid" style="margin-bottom:14px">
          <div class="kpi"><span>Captured Gross</span><strong>${money(captured)}</strong></div>
          <div class="kpi"><span>Commission Earned</span><strong>${money(comm)}</strong></div>
          <div class="kpi"><span>Restaurant Payable</span><strong>${money(restPayable)}</strong></div>
          <div class="kpi"><span>Refunded Total</span><strong>${money(refunded)}</strong></div>
        </div>
        <div class="card card-pad">
          <h3 style="margin-top:0">Payment &amp; Financial Ledger Breakdown (Integer Minor Units)</h3>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Order</th><th>Payment Model</th><th>Method / State</th><th>Gross</th><th>Commission</th><th>Restaurant Payable</th><th>External Payable</th><th>Settlement</th></tr></thead>
              <tbody>
                ${ordData.orders
                  .map(
                    (o) => `
                  <tr>
                    <td><strong>${esc(o.publicRef)}</strong></td>
                    <td>${esc(o.paymentModel)}</td>
                    <td>${esc(o.paymentMethod)} · <span class="badge ${o.paymentState === 'CAPTURED' ? 'success' : o.paymentState === 'REFUNDED' ? 'danger' : 'warning'}">${esc(o.paymentState)}</span></td>
                    <td>${money(o.totalMinor)}</td>
                    <td>${money(o.commissionMinor)}</td>
                    <td>${money(o.restaurantPayableMinor)}</td>
                    <td>${money(o.externalPlatformPayableMinor)}</td>
                    <td><span class="badge neutral">${esc(o.settlementStatus)}</span></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    // SCREEN 20: DELIVERY TRACKING SYNCHRONIZATION
    async 'delivery-sync'(el) {
      const ordData = await api('/admin/orders');
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Universal Delivery Tracking (3 Fulfillment Owners)</h3>
          <p class="muted">Live GPS is displayed ONLY when supplied by the source platform. GPS coordinates are never fabricated.</p>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Order</th><th>Platform</th><th>Delivery Owner</th><th>Status</th><th>Tracking</th><th>Inspect Live</th></tr></thead>
              <tbody>
                ${ordData.orders
                  .map(
                    (o) => `
                  <tr>
                    <td><strong>${esc(o.publicRef)}</strong></td>
                    <td>${esc(o.platformName)}</td>
                    <td><span class="badge info">${esc(o.deliveryOwner)}</span></td>
                    <td>${esc(o.status)}</td>
                    <td>${o.trackingSupported ? '<span class="badge success">Supported</span>' : '<span class="badge neutral">Status Only</span>'}</td>
                    <td><button class="btn secondary sm trk-btn" data-id="${o.id}">Fetch Telemetry</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          <pre id="trkOut" class="pi-pre" style="display:none;margin-top:12px"></pre>
        </div>
      `;
      el.querySelectorAll('.trk-btn').forEach((b) => {
        b.onclick = async () => {
          const out = document.getElementById('trkOut');
          out.style.display = 'block';
          const res = await api(`/marketplace/orders/${b.dataset.id}/tracking`);
          out.textContent = JSON.stringify(res, null, 2);
        };
      });
    },
  });
})();
