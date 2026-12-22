/* ==================== RASVIYO AI CONNECT — ENTERPRISE SUPER ADMIN MODULES ==================== */
(function () {
  const { api: adminApi, esc, money, toast: kkToast, registerScreens } = window.KKIntegrations;

  let onboard9 = {
    step: 1,
    restaurantName: '',
    brandName: '',
    websiteUrl: '',
    adminPortalUrl: '',
    contactPerson: '',
    email: '',
    phone: '',
    country: 'India',
    state: 'Madhya Pradesh',
    city: 'Gwalior',
    postalCode: '474002',
    address: '',
    lat: '26.2183',
    lng: '78.1828',
    branchName: 'Main Branch',
    discovery: null,
    authMethod: 'NATIVE_PAIRING',
    integrationMode: 'NATIVE_SDK',
    activationMode: 'FULL_ORDERING_AND_TRACKING',
    apiKey: '',
    apiSecret: '',
    bearerToken: '',
    grantCode: '',
    sampleJson: '{"product_id":"item_1","product_name":"Paneer Tikka","selling_price":280,"available":true}',
    aiMappingResult: null,
    website: null,
    syncResult: null,
    previewCatalog: null,
    testResult: null,
    approvalMode: 'FULL_ORDER_INTEGRATION',
  };

  // 1. Complete 9-Step Restaurant Website Onboarding Wizard (Section 5)
  async function renderOnboarding9Step(body) {
    const steps = [
      '1. Restaurant Info',
      '2. Platform Detection',
      '3. Authorization',
      '4. Capability Discovery',
      '5. AI Field Mapping',
      '6. Preview Data',
      '7. Connection Test',
      '8. Super Admin Approval',
      '9. Publish',
    ];

    body.innerHTML = `
      <div class="pi-head">
        <div>
          <div class="pi-kicker">RASVIYO AI CONNECT · 9-STEP ENTERPRISE WIZARD</div>
          <h2>Connect New Restaurant (Zero Menu Recreation)</h2>
          <p class="muted">Detect platform technologies cleanly without treating missing SDK as a broken site, verify real capabilities, preview data, and publish.</p>
        </div>
      </div>

      <div class="card card-pad" style="margin-bottom:14px">
        <div class="chips" style="flex-wrap:wrap;gap:6px">
          ${steps
            .map(
              (lbl, idx) =>
                `<button type="button" class="chip sm ${onboard9.step === idx + 1 ? 'active' : ''}" data-wstep="${idx + 1}">${lbl}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="card card-pad" id="ob9Stage"></div>
    `;

    body.querySelectorAll('[data-wstep]').forEach((b) => {
      b.onclick = () => {
        onboard9.step = Number(b.dataset.wstep);
        renderOnboarding9Step(body);
      };
    });

    const stage = body.querySelector('#ob9Stage');

    if (onboard9.step === 1) {
      stage.innerHTML = `
        <h3>Step 1 — Restaurant &amp; Branch Information</h3>
        <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:10px">
          <div class="field"><label>Restaurant Name *</label><input id="ob9RName" value="${esc(onboard9.restaurantName)}" placeholder="e.g. Royal Zaika Kitchen" /></div>
          <div class="field"><label>Brand Name</label><input id="ob9BName" value="${esc(onboard9.brandName)}" placeholder="e.g. Zaika Group" /></div>
          <div class="field"><label>Website URL *</label><input id="ob9Url" value="${esc(onboard9.websiteUrl)}" placeholder="https://restaurant.example.com or http://localhost:4000" /></div>
          <div class="field"><label>Admin Portal URL</label><input id="ob9AdminUrl" value="${esc(onboard9.adminPortalUrl)}" placeholder="https://admin.restaurant.example.com" /></div>
          <div class="field"><label>Contact Person</label><input id="ob9Contact" value="${esc(onboard9.contactPerson)}" placeholder="Owner / IT Lead" /></div>
          <div class="field"><label>Email Address</label><input id="ob9Email" value="${esc(onboard9.email)}" placeholder="owner@restaurant.in" /></div>
          <div class="field"><label>Phone Number</label><input id="ob9Phone" value="${esc(onboard9.phone)}" placeholder="+91-9876543210" /></div>
          <div class="field"><label>Country</label><input id="ob9Country" value="${esc(onboard9.country)}" /></div>
          <div class="field"><label>State</label><input id="ob9State" value="${esc(onboard9.state)}" /></div>
          <div class="field"><label>City</label><input id="ob9City" value="${esc(onboard9.city)}" /></div>
          <div class="field"><label>Postal / PIN Code</label><input id="ob9Pin" value="${esc(onboard9.postalCode)}" /></div>
          <div class="field"><label>Branch Name</label><input id="ob9Branch" value="${esc(onboard9.branchName)}" /></div>
          <div class="field"><label>Address</label><input id="ob9Addr" value="${esc(onboard9.address)}" placeholder="Street & Landmark" /></div>
          <div class="field"><label>Latitude</label><input id="ob9Lat" value="${esc(onboard9.lat)}" /></div>
          <div class="field"><label>Longitude</label><input id="ob9Lng" value="${esc(onboard9.lng)}" /></div>
        </div>
        <div class="row" style="margin-top:14px;gap:8px">
          <button type="button" class="btn" id="ob9Next1">Save &amp; Run Platform Detection →</button>
        </div>
      `;
      stage.querySelector('#ob9Next1').onclick = async () => {
        onboard9.restaurantName = stage.querySelector('#ob9RName').value.trim();
        onboard9.brandName = stage.querySelector('#ob9BName').value.trim();
        onboard9.websiteUrl = stage.querySelector('#ob9Url').value.trim();
        onboard9.adminPortalUrl = stage.querySelector('#ob9AdminUrl').value.trim();
        onboard9.contactPerson = stage.querySelector('#ob9Contact').value.trim();
        onboard9.email = stage.querySelector('#ob9Email').value.trim();
        onboard9.phone = stage.querySelector('#ob9Phone').value.trim();
        onboard9.country = stage.querySelector('#ob9Country').value.trim();
        onboard9.state = stage.querySelector('#ob9State').value.trim();
        onboard9.city = stage.querySelector('#ob9City').value.trim();
        onboard9.postalCode = stage.querySelector('#ob9Pin').value.trim();
        onboard9.branchName = stage.querySelector('#ob9Branch').value.trim();
        onboard9.address = stage.querySelector('#ob9Addr').value.trim();
        onboard9.lat = stage.querySelector('#ob9Lat').value.trim();
        onboard9.lng = stage.querySelector('#ob9Lng').value.trim();
        if (!onboard9.websiteUrl) return kkToast('Enter a Website URL first.');
        try {
          onboard9.discovery = await adminApi('/admin/connect/discover', {
            method: 'POST',
            body: { websiteUrl: onboard9.websiteUrl },
          });
          onboard9.integrationMode = onboard9.discovery.recommendedMode || 'REST_API';
          onboard9.authMethod = onboard9.discovery.recommendedAuthMethod || 'API_KEY';
          onboard9.activationMode = onboard9.discovery.recommendedActivationMode || 'CATALOG_SYNC_ONLY';
          onboard9.step = 2;
          renderOnboarding9Step(body);
        } catch (e) {
          kkToast(e.message);
        }
      };
      return;
    }

    if (onboard9.step === 2) {
      const d = onboard9.discovery;
      stage.innerHTML = `
        <h3>Step 2 — Intelligent Platform Detection</h3>
        ${
          !d
            ? '<p class="muted">Enter a website URL in Step 1 to run detection.</p>'
            : `
          <div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0">
            <span class="badge info">Platform: ${esc(d.detectedTechnology || d.providerName || 'Custom Website')}</span>
            <span class="badge ${d.compatible ? 'success' : 'warning'}">Status: ${esc(d.v4Status || 'PLATFORM_IDENTIFIED')}</span>
            <span class="badge neutral">Recommended Mode: ${esc(d.recommendedMode)}</span>
          </div>
          <p class="muted">${esc(d.summary || 'Missing Rasviyo SDK is informational only — choose an authorized API, WooCommerce, Shopify, Feed, or Partner Portal workflow below.')}</p>
          <div style="margin-top:12px"><strong>Detected Signals:</strong> ${(d.signals || []).map((s) => `<span class="badge neutral" style="margin:2px">${esc(s)}</span>`).join(' ') || '<span class="muted">Standard HTTPS metadata</span>'}</div>
          <div class="row" style="margin-top:14px;gap:8px">
            <button type="button" class="btn secondary" id="ob9Back2">← Back</button>
            <button type="button" class="btn" id="ob9Next2">Continue to Authorization →</button>
          </div>`
        }
      `;
      if (stage.querySelector('#ob9Back2')) stage.querySelector('#ob9Back2').onclick = () => { onboard9.step = 1; renderOnboarding9Step(body); };
      if (stage.querySelector('#ob9Next2')) stage.querySelector('#ob9Next2').onclick = () => { onboard9.step = 3; renderOnboarding9Step(body); };
      return;
    }

    if (onboard9.step === 3) {
      stage.innerHTML = `
        <h3>Step 3 — Merchant Authorization (Official Auth Only)</h3>
        <p class="muted">Credentials are encrypted at rest with AES-256-GCM. Never fabricates third-party tokens or bypasses WAF/MFA.</p>
        <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:10px">
          <div class="field"><label>Integration Mode</label><input id="ob9Mode" value="${esc(onboard9.integrationMode)}" /></div>
          <div class="field"><label>Auth Method</label><input id="ob9Auth" value="${esc(onboard9.authMethod)}" /></div>
          <div class="field"><label>Activation Mode</label><input id="ob9Act" value="${esc(onboard9.activationMode)}" /></div>
          <div class="field"><label>Pairing Grant Code (Native SDK)</label><input id="ob9Grant" value="${esc(onboard9.grantCode)}" placeholder="Optional KK-PAIR-..." /></div>
          <div class="field"><label>API Key / Consumer Key</label><input id="ob9Key" value="${esc(onboard9.apiKey)}" placeholder="Provider-issued key" /></div>
          <div class="field"><label>API Secret / Bearer Token</label><input id="ob9Sec" type="password" value="${esc(onboard9.apiSecret)}" placeholder="Encrypted with AES-256-GCM" /></div>
        </div>
        <div class="row" style="margin-top:14px;gap:8px">
          <button type="button" class="btn secondary" id="ob9GenPair">Generate Khana Khajana Pairing Code</button>
          <button type="button" class="btn" id="ob9DoAuth">Authorize &amp; Discover Capabilities →</button>
        </div>
      `;
      stage.querySelector('#ob9GenPair').onclick = async () => {
        try {
          const p = await adminApi('/admin/connect/khana-khajana/pairing-code', { method: 'POST', body: {} });
          onboard9.grantCode = p.grantCode;
          stage.querySelector('#ob9Grant').value = p.grantCode;
          kkToast(`Pairing code issued: ${p.grantCode}`);
        } catch (e) { kkToast(e.message); }
      };
      stage.querySelector('#ob9DoAuth').onclick = async () => {
        onboard9.integrationMode = stage.querySelector('#ob9Mode').value.trim();
        onboard9.authMethod = stage.querySelector('#ob9Auth').value.trim();
        onboard9.activationMode = stage.querySelector('#ob9Act').value.trim();
        onboard9.grantCode = stage.querySelector('#ob9Grant').value.trim();
        onboard9.apiKey = stage.querySelector('#ob9Key').value.trim();
        onboard9.apiSecret = stage.querySelector('#ob9Sec').value.trim();
        try {
          const payload = {
            websiteUrl: onboard9.websiteUrl,
            merchantName: onboard9.restaurantName || onboard9.brandName || undefined,
            integrationMode: onboard9.integrationMode,
            authMethod: onboard9.authMethod,
            activationMode: onboard9.activationMode,
          };
          if (onboard9.grantCode) payload.authorizationGrantCode = onboard9.grantCode;
          if (onboard9.apiKey) payload.apiKey = onboard9.apiKey;
          if (onboard9.apiSecret) {
            if (onboard9.authMethod === 'BEARER_TOKEN') payload.bearerToken = onboard9.apiSecret;
            else payload.apiSecret = onboard9.apiSecret;
          }
          const res = await adminApi('/admin/connect/websites', { method: 'POST', body: payload });
          onboard9.website = res.website;
          onboard9.step = 4;
          kkToast('Authorization stored in AES-256-GCM vault');
          renderOnboarding9Step(body);
        } catch (e) { kkToast(e.message); }
      };
      return;
    }

    if (onboard9.step === 4) {
      const caps = onboard9.website?.capabilities || {};
      const rows = [
        ['Catalogue Import (Restaurants & Items)', Boolean(caps.restaurantSync && caps.itemSync)],
        ['Price Synchronization', Boolean(caps.priceSync)],
        ['Availability & Stock Sync', Boolean(caps.stockSync)],
        ['Live Quotation', Boolean(caps.liveQuote)],
        ['Order Creation', Boolean(caps.orderCreate)],
        ['Order Cancellation', Boolean(caps.orderCancel)],
        ['Order & Delivery Tracking', Boolean(caps.deliveryTracking)],
        ['Real-time Webhooks', Boolean(caps.webhooks)],
      ];
      stage.innerHTML = `
        <h3>Step 4 — Capability Discovery</h3>
        <table class="table" style="margin-top:10px">
          <thead><tr><th>Capability</th><th>Status</th></tr></thead>
          <tbody>
            ${rows.map(([k, ok]) => `<tr><td>${esc(k)}</td><td><span class="badge ${ok ? 'success' : 'warning'}">${ok ? 'Supported' : 'Not Supported'}</span></td></tr>`).join('')}
          </tbody>
        </table>
        <div class="row" style="margin-top:14px;gap:8px">
          <button type="button" class="btn" id="ob9Next4">Continue to AI Field Mapping →</button>
        </div>
      `;
      stage.querySelector('#ob9Next4').onclick = () => { onboard9.step = 5; renderOnboarding9Step(body); };
      return;
    }

    if (onboard9.step === 5) {
      stage.innerHTML = `
        <h3>Step 5 — AI-Assisted Field Mapping (Administrator Review)</h3>
        <div class="field" style="margin-top:10px">
          <label>Sample External Menu Item JSON</label>
          <textarea id="ob9Sample" rows="4">${esc(onboard9.sampleJson)}</textarea>
        </div>
        <div class="row" style="margin-top:10px;gap:8px">
          <button type="button" class="btn secondary" id="ob9RunAiMap">Generate AI Mapping Proposal</button>
          <button type="button" class="btn" id="ob9Next5">Sync &amp; Preview Imported Data →</button>
        </div>
        ${
          onboard9.aiMappingResult
            ? `<div style="margin-top:12px"><strong>Proposed Mappings (${onboard9.aiMappingResult.mappings.length}):</strong>
                <table class="table" style="margin-top:6px">
                  <thead><tr><th>Source Field</th><th>Canonical Field</th><th>Confidence</th></tr></thead>
                  <tbody>${onboard9.aiMappingResult.mappings.map((m) => `<tr><td><code>${esc(m.sourceField)}</code></td><td><code>${esc(m.targetField)}</code></td><td>${m.confidence}%</td></tr>`).join('')}</tbody>
                </table></div>`
            : ''
        }
      `;
      stage.querySelector('#ob9RunAiMap').onclick = async () => {
        onboard9.sampleJson = stage.querySelector('#ob9Sample').value;
        try {
          const parsed = JSON.parse(onboard9.sampleJson);
          onboard9.aiMappingResult = await adminApi('/admin/connect/ai/suggest-mappings', {
            method: 'POST',
            body: { entityType: 'MENU_ITEM', samplePayload: parsed },
          });
          renderOnboarding9Step(body);
        } catch (e) { kkToast(e.message); }
      };
      stage.querySelector('#ob9Next5').onclick = async () => {
        if (onboard9.website) {
          try {
            onboard9.syncResult = await adminApi(`/admin/connect/websites/${onboard9.website.id}/sync`, { method: 'POST', body: { syncType: 'FULL' } });
            onboard9.previewCatalog = await adminApi(`/connect/catalog?websiteId=${encodeURIComponent(onboard9.website.id)}&includeUnpublished=true&pageSize=20`);
          } catch (e) { kkToast(e.message); }
        }
        onboard9.step = 6;
        renderOnboarding9Step(body);
      };
      return;
    }

    if (onboard9.step === 6) {
      const cat = onboard9.previewCatalog;
      stage.innerHTML = `
        <h3>Step 6 — Preview Imported Data Before Publishing</h3>
        ${
          onboard9.syncResult
            ? `<div class="kpi-grid" style="margin:10px 0">
                <div class="kpi"><div class="kpi-label">Restaurants</div><div class="kpi-val">${onboard9.syncResult.restaurantsSynced}</div></div>
                <div class="kpi"><div class="kpi-label">Branches</div><div class="kpi-val">${onboard9.syncResult.branchesSynced}</div></div>
                <div class="kpi"><div class="kpi-label">Categories</div><div class="kpi-val">${onboard9.syncResult.categoriesSynced}</div></div>
                <div class="kpi"><div class="kpi-label">Food Items</div><div class="kpi-val">${onboard9.syncResult.itemsSynced}</div></div>
              </div>`
            : '<p class="muted">Authorize & sync in Steps 3–5 to preview imported items.</p>'
        }
        ${
          cat && cat.items && cat.items.length
            ? `<table class="table"><thead><tr><th>Item</th><th>Category</th><th>Price</th><th>Availability</th></tr></thead><tbody>
                ${cat.items.slice(0, 12).map((it) => `<tr><td>${esc(it.name)}</td><td>${esc(it.categoryName || 'Menu')}</td><td>${money(it.discountedPriceMinor)}</td><td><span class="badge ${it.available ? 'success' : 'danger'}">${it.available ? 'Available' : 'Out of Stock'}</span></td></tr>`).join('')}
              </tbody></table>`
            : ''
        }
        <div class="row" style="margin-top:14px;gap:8px">
          <button type="button" class="btn" id="ob9Next6">Run Authorized Connection Test →</button>
        </div>
      `;
      stage.querySelector('#ob9Next6').onclick = async () => {
        if (onboard9.website) {
          try {
            onboard9.testResult = await adminApi(`/admin/connect/websites/${onboard9.website.id}/test`, { method: 'POST', body: {} });
          } catch (e) { kkToast(e.message); }
        }
        onboard9.step = 7;
        renderOnboarding9Step(body);
      };
      return;
    }

    if (onboard9.step === 7) {
      const t = onboard9.testResult;
      stage.innerHTML = `
        <h3>Step 7 — Connection Testing (Read-Only &amp; Live Quote Checks)</h3>
        ${
          t
            ? `<div class="badge ${t.ok ? 'success' : 'danger'}" style="margin:10px 0">${t.ok ? 'All Required Checks Passed' : 'Checks Require Attention'}</div>
               <pre style="background:#f8fafc;padding:12px;border-radius:10px;overflow:auto;font-size:12px">${esc(JSON.stringify(t, null, 2))}</pre>`
            : '<p class="muted">No test run yet.</p>'
        }
        <div class="row" style="margin-top:14px;gap:8px">
          <button type="button" class="btn" id="ob9Next7">Proceed to Super Admin Approval →</button>
        </div>
      `;
      stage.querySelector('#ob9Next7').onclick = () => { onboard9.step = 8; renderOnboarding9Step(body); };
      return;
    }

    if (onboard9.step === 8) {
      stage.innerHTML = `
        <h3>Step 8 — Super Admin Approval</h3>
        <p class="muted">Select the approved operational scope based on verified capabilities:</p>
        <div class="field" style="max-width:420px;margin-top:10px">
          <label>Approval Scope</label>
          <select id="ob9Approval">
            <option value="FULL_ORDER_INTEGRATION">Full Order Integration (Menu + Live Quote + POS/KDS Orders)</option>
            <option value="CATALOG_ONLY">Catalogue-Only Integration (Browse / Referral)</option>
            <option value="MANUAL_FULFILLMENT">Partner-Portal Fulfillment Fallback</option>
          </select>
        </div>
        <div class="row" style="margin-top:14px;gap:8px">
          <button type="button" class="btn" id="ob9Next8">Approve &amp; Go to Publish →</button>
        </div>
      `;
      stage.querySelector('#ob9Next8').onclick = () => {
        onboard9.approvalMode = stage.querySelector('#ob9Approval').value;
        onboard9.step = 9;
        renderOnboarding9Step(body);
      };
      return;
    }

    stage.innerHTML = `
      <h3>Step 9 — Publish to Rasviyo Web &amp; Mobile App</h3>
      <p class="muted">Approved Mode: <strong>${esc(onboard9.approvalMode)}</strong> · Website: <strong>${esc(onboard9.website?.merchantName || onboard9.websiteUrl || 'Not connected')}</strong></p>
      <div class="row" style="margin-top:14px;gap:8px">
        <button type="button" class="btn" id="ob9PublishBtn">Publish Restaurant &amp; Activate Sync</button>
      </div>
    `;
    stage.querySelector('#ob9PublishBtn').onclick = async () => {
      if (!onboard9.website) return kkToast('Complete Steps 1–7 first.');
      try {
        await adminApi(`/admin/connect/websites/${onboard9.website.id}/publish`, { method: 'POST', body: { published: true } });
        kkToast(`Published ${onboard9.website.merchantName} live on Rasviyo!`);
      } catch (e) { kkToast(e.message); }
    };
  }

  // 2. Connector Marketplace & Version Management (23 Connectors)
  async function renderConnectorMarketplace(body) {
    const data = await adminApi('/admin/connect/connectors');
    body.innerHTML = `
      <div class="pi-head">
        <div>
          <div class="pi-kicker">PLUGIN ARCHITECTURE · 23 CONNECTOR TYPES</div>
          <h2>Connector Marketplace &amp; Version Management</h2>
          <p class="muted">Manage all ${data.total} universal connector plugins, versions, lifecycle states, and SDK reference implementations.</p>
        </div>
      </div>
      <div class="card card-pad">
        <table class="table">
          <thead><tr><th>Connector</th><th>Type</th><th>Category</th><th>Version</th><th>Lifecycle</th><th>Capabilities</th><th>Actions</th></tr></thead>
          <tbody>
            ${data.connectors
              .map(
                (c) => `
              <tr>
                <td><strong>${esc(c.displayName)}</strong><div class="muted" style="font-size:12px">${esc(c.sdkReferencePath || c.description)}</div></td>
                <td><code>${esc(c.connectorType)}</code></td>
                <td>${esc(c.category)}</td>
                <td><span class="badge info">v${esc(c.activeVersion)}</span></td>
                <td><span class="badge ${c.lifecycleStatus === 'ACTIVE' ? 'success' : 'warning'}">${esc(c.lifecycleStatus)}</span></td>
                <td>${c.capabilities.length} / 17</td>
                <td>
                  <button class="btn secondary sm ver-bump" data-type="${esc(c.connectorType)}">Bump Version</button>
                  <button class="btn secondary sm life-toggle" data-type="${esc(c.connectorType)}" data-next="${c.lifecycleStatus === 'ACTIVE' ? 'DEPRECATED' : 'ACTIVE'}">${c.lifecycleStatus === 'ACTIVE' ? 'Deprecate' : 'Activate'}</button>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
    body.querySelectorAll('.ver-bump').forEach((b) => {
      b.onclick = async () => {
        const nextVer = prompt(`New version for ${b.dataset.type}:`, '1.2.0');
        if (!nextVer) return;
        await adminApi(`/admin/connect/connectors/${b.dataset.type}/version`, { method: 'POST', body: { version: nextVer } });
        kkToast(`${b.dataset.type} updated to v${nextVer}`);
        renderConnectorMarketplace(body);
      };
    });
    body.querySelectorAll('.life-toggle').forEach((b) => {
      b.onclick = async () => {
        await adminApi(`/admin/connect/connectors/${b.dataset.type}/lifecycle`, {
          method: 'PATCH',
          body: { lifecycleStatus: b.dataset.next },
        });
        kkToast(`${b.dataset.type} -> ${b.dataset.next}`);
        renderConnectorMarketplace(body);
      };
    });
  }

  // 3. 17-Capability Matrix
  async function renderCapabilityMatrix(body) {
    const data = await adminApi('/admin/connect/capabilities-matrix');
    const caps = data.allCapabilities;
    body.innerHTML = `
      <div class="pi-head">
        <div>
          <div class="pi-kicker">EXPLICIT CAPABILITY DISCOVERY · NEVER ASSUMED</div>
          <h2>17-Capability Matrix</h2>
          <p class="muted">Real verified capabilities per connected website and across all 23 connector plugins.</p>
        </div>
      </div>
      <div class="card card-pad" style="overflow:auto">
        <table class="table" style="font-size:12px">
          <thead><tr><th>Connector / Website</th>${caps.map((c) => `<th>${esc(c.replace(/_/g, ' '))}</th>`).join('')}</tr></thead>
          <tbody>
            ${data.websites
              .map(
                (w) => `<tr><td><strong>${esc(w.merchantName)}</strong><div class="muted">${esc(w.enterpriseStatus)}</div></td>${caps
                  .map((c) => `<td>${w.capabilities[c] ? '✅' : '—'}</td>`)
                  .join('')}</tr>`
              )
              .join('')}
            ${data.connectorPlugins
              .slice(0, 12)
              .map(
                (p) => `<tr><td><code>${esc(p.connectorType)}</code></td>${caps
                  .map((c) => `<td>${p.capabilities[c] ? '✓' : '·'}</td>`)
                  .join('')}</tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // 4. Import Review Queue & AI Field Mapping Review
  async function renderImportReviewQueue(body) {
    const [queue, mappings] = await Promise.all([
      adminApi('/admin/connect/import-review-queue'),
      adminApi('/admin/connect/field-mappings'),
    ]);
    body.innerHTML = `
      <div class="pi-head">
        <div>
          <div class="pi-kicker">CANONICAL DATA INTEGRITY · ZERO SILENT DROPS</div>
          <h2>Import Validation Errors &amp; AI Mapping Review</h2>
          <p class="muted">Incomplete or rejected records are queued here for administrator review alongside canonical mapping rules.</p>
        </div>
      </div>
      <div class="card card-pad" style="margin-bottom:14px">
        <h3>Import Review Queue (${queue.pending} Pending / ${queue.total} Total)</h3>
        ${
          queue.items.length === 0
            ? '<p class="muted">No rejected or incomplete import records pending review.</p>'
            : `<table class="table"><thead><tr><th>Entity</th><th>External ID</th><th>Missing Fields</th><th>Errors</th><th>Status</th><th>Action</th></tr></thead><tbody>
                ${queue.items
                  .map(
                    (it) => `<tr>
                    <td>${esc(it.entityType)}</td>
                    <td><code>${esc(it.externalEntityId || 'missing')}</code></td>
                    <td>${esc((it.missingFields || []).join(', '))}</td>
                    <td>${esc((it.validationErrors || []).join('; '))}</td>
                    <td><span class="badge ${it.status === 'PENDING_REVIEW' ? 'warning' : 'success'}">${esc(it.status)}</span></td>
                    <td>${it.status === 'PENDING_REVIEW' ? `<button class="btn sm res-irq" data-id="${it.id}" data-st="APPROVED_FIXED">Approve Fixed</button> <button class="btn secondary sm res-irq" data-id="${it.id}" data-st="DISMISSED">Dismiss</button>` : 'Done'}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody></table>`
        }
      </div>
      <div class="card card-pad">
        <h3>Canonical Field Mapping Rules (${mappings.total})</h3>
        <table class="table">
          <thead><tr><th>Connector</th><th>Entity</th><th>Source Path</th><th>Target Field</th><th>Transform</th><th>Review</th></tr></thead>
          <tbody>
            ${mappings.rules
              .map(
                (r) => `<tr>
                  <td><code>${esc(r.connectorId)}</code></td>
                  <td>${esc(r.entityType)}</td>
                  <td><code>${esc(r.sourcePath)}</code></td>
                  <td><code>${esc(r.targetField)}</code></td>
                  <td>${esc(r.transformType)}</td>
                  <td><span class="badge ${r.reviewStatus === 'APPROVED' ? 'success' : 'warning'}">${esc(r.reviewStatus)}</span></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
    body.querySelectorAll('.res-irq').forEach((b) => {
      b.onclick = async () => {
        await adminApi(`/admin/connect/import-review-queue/${b.dataset.id}/resolve`, {
          method: 'POST',
          body: { status: b.dataset.st, resolutionNote: 'Resolved from Super Admin console' },
        });
        kkToast(`Import item marked ${b.dataset.st}`);
        renderImportReviewQueue(body);
      };
    });
  }

  // 5. Live Synchronization Monitor & Transactional Outbox
  async function renderLiveSyncMonitor(body) {
    const mon = await adminApi('/admin/connect/sync/monitor');
    body.innerHTML = `
      <div class="pi-head">
        <div>
          <div class="pi-kicker">BACKGROUND SYNC ENGINE · CHECKPOINTS · DLQ · OUTBOX</div>
          <h2>Live Synchronization Monitor</h2>
          <p class="muted">Track cursor checkpoints, retries, dead-letter jobs, and transactional outbox delivery.</p>
        </div>
        <button class="btn sm" id="procOutboxBtn">Process Due Outbox Events</button>
      </div>
      <div class="kpi-grid" style="margin-bottom:14px">
        <div class="kpi"><div class="kpi-label">Total Jobs</div><div class="kpi-val">${mon.summary.totalJobs}</div></div>
        <div class="kpi"><div class="kpi-label">Completed</div><div class="kpi-val">${mon.summary.completed}</div></div>
        <div class="kpi"><div class="kpi-label">Dead-Letter</div><div class="kpi-val">${mon.summary.deadLetter}</div></div>
        <div class="kpi"><div class="kpi-label">Pending Outbox</div><div class="kpi-val">${mon.summary.pendingOutbox}</div></div>
      </div>
      <div class="card card-pad" style="margin-bottom:14px">
        <h3>Sync Checkpoints (${mon.checkpoints.length})</h3>
        ${
          mon.checkpoints.length === 0
            ? '<p class="muted">No sync checkpoints recorded yet.</p>'
            : `<table class="table"><thead><tr><th>Integration</th><th>Sync Type</th><th>Cursor</th><th>Records</th><th>Stale Limit</th><th>Last Success</th></tr></thead><tbody>
                ${mon.checkpoints.map((c) => `<tr><td><code>${esc(c.integrationId)}</code></td><td>${esc(c.syncType)}</td><td><code>${esc(c.cursorToken || '—')}</code></td><td>${c.recordsSynced}</td><td>${c.staleThresholdMinutes}m</td><td>${esc(c.lastSuccessAt || 'Never')}</td></tr>`).join('')}
              </tbody></table>`
        }
      </div>
      <div class="card card-pad">
        <h3>Enterprise Sync Jobs &amp; Dead-Letter Replay</h3>
        ${
          mon.jobs.length === 0
            ? '<p class="muted">No queued sync jobs.</p>'
            : `<table class="table"><thead><tr><th>Job ID</th><th>Integration</th><th>Type</th><th>State</th><th>Attempts</th><th>Action</th></tr></thead><tbody>
                ${mon.jobs.map((j) => `<tr><td><code>${esc(j.id)}</code></td><td>${esc(j.integrationId)}</td><td>${esc(j.syncType)}</td><td><span class="badge ${j.state === 'COMPLETED' ? 'success' : j.state === 'DEAD_LETTER' ? 'danger' : 'info'}">${esc(j.state)}</span></td><td>${j.attempt}/${j.maxAttempts}</td><td>${j.state === 'DEAD_LETTER' ? `<button class="btn sm replay-dlq" data-id="${j.id}">Replay</button>` : '—'}</td></tr>`).join('')}
              </tbody></table>`
        }
      </div>
    `;
    body.querySelector('#procOutboxBtn').onclick = async () => {
      const r = await adminApi('/admin/connect/outbox/process', { method: 'POST', body: {} });
      kkToast(`Outbox processed: ${r.delivered} delivered, ${r.deadLettered} dead-lettered`);
      renderLiveSyncMonitor(body);
    };
    body.querySelectorAll('.replay-dlq').forEach((b) => {
      b.onclick = async () => {
        await adminApi(`/admin/connect/sync/jobs/${b.dataset.id}/replay`, { method: 'POST', body: {} });
        kkToast(`Replayed job ${b.dataset.id}`);
        renderLiveSyncMonitor(body);
      };
    });
  }

  // 6. Order Routing, 20-State Lifecycle & Manual Review Queue
  async function renderOrderRoutingOps(body) {
    const data = await adminApi('/admin/connect/order-lifecycles');
    body.innerHTML = `
      <div class="pi-head">
        <div>
          <div class="pi-kicker">20-STATE ORDER LIFECYCLE · SOURCE = RASVIYO</div>
          <h2>Order Routing, Forwarded Orders &amp; Manual Review Queue</h2>
          <p class="muted">Validated 20-state machine preventing invalid transitions, duplicates, and out-of-order regressions.</p>
        </div>
      </div>
      <div class="kpi-grid" style="margin-bottom:14px">
        <div class="kpi"><div class="kpi-label">Tracked Lifecycles</div><div class="kpi-val">${data.total}</div></div>
        <div class="kpi"><div class="kpi-label">Manual Review Queue</div><div class="kpi-val">${data.manualReviewCount}</div></div>
        <div class="kpi"><div class="kpi-label">Failed / Attention</div><div class="kpi-val">${data.failedCount}</div></div>
        <div class="kpi"><div class="kpi-label">Forwarding Attempts</div><div class="kpi-val">${data.forwardingAttempts.length}</div></div>
      </div>
      <div class="card card-pad">
        ${
          data.lifecycles.length === 0
            ? '<p class="muted">No Connect orders routed yet. Orders placed via Rasviyo Connect appear here with POS/KDS ticket IDs and full immutable event history.</p>'
            : `<table class="table"><thead><tr><th>Order ID</th><th>Branch</th><th>External ID</th><th>POS / KDS</th><th>State</th><th>Events</th></tr></thead><tbody>
                ${data.lifecycles
                  .map(
                    (l) => `<tr>
                    <td><code>${esc(l.orderId)}</code></td>
                    <td>${esc(l.branchId)}</td>
                    <td><code>${esc(l.externalOrderId || 'pending')}</code></td>
                    <td>${esc(l.posTicketId || '—')} / ${esc(l.kdsTicketId || '—')}</td>
                    <td><span class="badge ${l.state === 'DELIVERED' || l.state === 'RESTAURANT_ACCEPTED' ? 'success' : l.state === 'MANUAL_REVIEW_REQUIRED' || l.state === 'FORWARDING_FAILED' ? 'danger' : 'info'}">${esc(l.state)}</span></td>
                    <td>${l.events.length}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody></table>`
        }
      </div>
    `;
  }

  // 7. Geographic Serviceability Zones
  async function renderServiceabilityZones(body) {
    const areas = await adminApi('/admin/connect/service-areas');
    body.innerHTML = `
      <div class="pi-head">
        <div>
          <div class="pi-kicker">COUNTRY → STATE → CITY → LOCALITY → BRANCH</div>
          <h2>Serviceability Zones &amp; Address Validator</h2>
          <p class="muted">Validate actual customer delivery address, radius, PIN codes, and holiday schedules before checkout.</p>
        </div>
      </div>
      <div class="card card-pad" style="margin-bottom:14px">
        <h3>Configured Branch Service Areas (${areas.length})</h3>
        <table class="table">
          <thead><tr><th>Branch</th><th>City / State</th><th>Radius</th><th>Serviceable PINs</th><th>Delivery</th><th>Pickup</th></tr></thead>
          <tbody>
            ${areas
              .map(
                (a) => `<tr>
                  <td><code>${esc(a.branchId)}</code></td>
                  <td>${esc(a.cityName)}, ${esc(a.stateName)}</td>
                  <td>${a.deliveryRadiusKm} km</td>
                  <td>${esc((a.serviceablePinCodes || []).join(', '))}</td>
                  <td><span class="badge ${a.deliveryEnabled ? 'success' : 'danger'}">${a.deliveryEnabled ? 'Enabled' : 'Disabled'}</span></td>
                  <td><span class="badge ${a.pickupEnabled ? 'success' : 'neutral'}">${a.pickupEnabled ? 'Enabled' : 'Off'}</span></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // 8. AI Usage, Cost Monitoring & System Notifications
  async function renderAiUsageNotifications(body) {
    const [usage, notif] = await Promise.all([
      adminApi('/admin/connect/ai/usage'),
      adminApi('/admin/connect/notifications'),
    ]);
    body.innerHTML = `
      <div class="pi-head">
        <div>
          <div class="pi-kicker">AI TELEMETRY &amp; PROMPT-INJECTION GUARD</div>
          <h2>AI Usage, Cost Monitoring &amp; System Notifications</h2>
        </div>
      </div>
      <div class="kpi-grid" style="margin-bottom:14px">
        <div class="kpi"><div class="kpi-label">AI Sessions</div><div class="kpi-val">${usage.totalSessions}</div></div>
        <div class="kpi"><div class="kpi-label">Prompt Tokens</div><div class="kpi-val">${usage.totalPromptTokens}</div></div>
        <div class="kpi"><div class="kpi-label">Estimated Cost</div><div class="kpi-val">$${usage.totalEstimatedCostUsd}</div></div>
        <div class="kpi"><div class="kpi-label">Injection Flags Blocked</div><div class="kpi-val">${usage.totalPromptInjectionFlags}</div></div>
      </div>
      <div class="card card-pad">
        <h3>System Notifications (${notif.unread} Unread)</h3>
        ${
          notif.notifications.length === 0
            ? '<p class="muted">All systems nominal. No active notifications.</p>'
            : `<table class="table"><thead><tr><th>Severity</th><th>Category</th><th>Title</th><th>Message</th><th>Action</th></tr></thead><tbody>
                ${notif.notifications
                  .map(
                    (n) => `<tr>
                    <td><span class="badge ${n.severity === 'CRITICAL' ? 'danger' : n.severity === 'WARNING' ? 'warning' : 'info'}">${esc(n.severity)}</span></td>
                    <td>${esc(n.category)}</td>
                    <td><strong>${esc(n.title)}</strong></td>
                    <td>${esc(n.message)}</td>
                    <td>${n.acknowledged ? 'Acknowledged' : `<button class="btn secondary sm ack-ntf" data-id="${n.id}">Acknowledge</button>`}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody></table>`
        }
      </div>
    `;
    body.querySelectorAll('.ack-ntf').forEach((b) => {
      b.onclick = async () => {
        await adminApi(`/admin/connect/notifications/${b.dataset.id}/acknowledge`, { method: 'POST', body: {} });
        renderAiUsageNotifications(body);
      };
    });
  }

  registerScreens({
    'onboarding-9step': renderOnboarding9Step,
    'connector-marketplace': renderConnectorMarketplace,
    'capability-matrix': renderCapabilityMatrix,
    'import-review': renderImportReviewQueue,
    'live-sync-monitor': renderLiveSyncMonitor,
    'order-routing-ops': renderOrderRoutingOps,
    'serviceability-zones': renderServiceabilityZones,
    'ai-usage-notifications': renderAiUsageNotifications,
  });
})();
