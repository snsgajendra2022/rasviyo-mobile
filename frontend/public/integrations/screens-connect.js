/* ==================== RASVIYO CONNECT — UNIVERSAL WEBSITE CONNECTION HUB ==================== */
(function () {
  const { api: adminApi, esc, money, toast: kkToast, registerScreens } = window.KKIntegrations;

  let wizardState = {
    step: 1,
    websiteUrl: '',
    discovery: null,
    website: null,
    syncResult: null,
    testResult: null,
    aiDocResult: null,
    aiMapResult: null,
    aiErrResult: null,
    activeTab: 'wizard',
  };

  async function renderConnectHub(body) {
    let websitesRes = { total: 0, websites: [] };
    let reports = {
      summary: {
        totalConnectedWebsites: 0,
        publishedWebsites: 0,
        multiTenantHubs: 0,
        degradedWebsites: 0,
        totalSyncedRestaurants: 0,
        totalSyncedFoodItems: 0,
        coveredCitiesCount: 0,
        coveredPinCodesCount: 0,
        totalRoutedOrders: 0,
        totalGmvMinor: 0,
        avgHealthScore: 100,
        avgLatencyMs: 0,
      },
      recentAudits: [],
    };
    try {
      [websitesRes, reports] = await Promise.all([
        adminApi('/admin/connect/websites?pageSize=100'),
        adminApi('/admin/connect/reports'),
      ]);
    } catch (e) {
      body.innerHTML = `<div class="card card-pad"><h3>Rasviyo Connect Unavailable</h3><p class="muted">${esc(e.message)}</p></div>`;
      return;
    }

    const s = reports.summary;
    const websites = websitesRes.websites || [];

    body.innerHTML = `
      <div class="pi-head">
        <div>
          <h2>Rasviyo Connect — Universal Website Hub (100+ Ready)</h2>
          <p class="muted">Connect multi-tenant restaurant hubs or independent Node.js, Next.js &amp; Laravel websites in 6 guided steps with zero manual field mapping.</p>
        </div>
        <div class="pi-actions">
          <button class="btn secondary sm" id="rcBulkSyncBtn">Bulk Sync All (${websites.length})</button>
          <button class="btn sm" id="rcRefreshBtn">Refresh</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-label">Connected Websites</div><div class="kpi-val">${s.totalConnectedWebsites}</div><div class="kpi-sub">${s.publishedWebsites} Published · ${s.multiTenantHubs} Multi-Tenant Hubs</div></div>
        <div class="kpi"><div class="kpi-label">Synced Restaurants &amp; Items</div><div class="kpi-val">${s.totalSyncedRestaurants} / ${s.totalSyncedFoodItems}</div><div class="kpi-sub">${s.coveredCitiesCount} Cities · ${s.coveredPinCodesCount} PIN Codes</div></div>
        <div class="kpi"><div class="kpi-label">Routed Orders &amp; GMV</div><div class="kpi-val">${s.totalRoutedOrders}</div><div class="kpi-sub">${money(s.totalGmvMinor)} · POS &amp; Kitchen TV Synced</div></div>
        <div class="kpi"><div class="kpi-label">Network Health</div><div class="kpi-val">${s.avgHealthScore}%</div><div class="kpi-sub">Avg Latency ${s.avgLatencyMs}ms · ${s.degradedWebsites} Degraded</div></div>
      </div>

      <div class="chips" style="margin:14px 0">
        <button class="chip ${wizardState.activeTab === 'wizard' ? 'active' : ''}" data-rctab="wizard">1. One-Click Connect Wizard</button>
        <button class="chip ${wizardState.activeTab === 'websites' ? 'active' : ''}" data-rctab="websites">2. Connected Websites (${websites.length})</button>
        <button class="chip ${wizardState.activeTab === 'ai' ? 'active' : ''}" data-rctab="ai">3. AI Onboarding &amp; Diagnostics</button>
        <button class="chip ${wizardState.activeTab === 'sdk' ? 'active' : ''}" data-rctab="sdk">4. Reusable SDK Setup</button>
        <button class="chip ${wizardState.activeTab === 'audit' ? 'active' : ''}" data-rctab="audit">5. Audit &amp; Reports</button>
      </div>

      <div id="rcTabPane"></div>
    `;

    body.querySelector('#rcRefreshBtn').onclick = () => renderConnectHub(body);
    body.querySelector('#rcBulkSyncBtn').onclick = async () => {
      try {
        const res = await adminApi('/admin/connect/websites/bulk-sync', { method: 'POST', body: { concurrency: 10 } });
        kkToast(`Bulk sync complete: ${res.succeeded}/${res.requested} websites synced`);
        renderConnectHub(body);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };
    body.querySelectorAll('[data-rctab]').forEach((btn) => {
      btn.onclick = () => {
        wizardState.activeTab = btn.dataset.rctab;
        renderConnectHub(body);
      };
    });

    const pane = body.querySelector('#rcTabPane');
    if (wizardState.activeTab === 'wizard') renderWizard(pane, body);
    else if (wizardState.activeTab === 'websites') renderWebsitesTable(pane, websites, body);
    else if (wizardState.activeTab === 'ai') renderAiStudio(pane);
    else if (wizardState.activeTab === 'sdk') renderSdkDocs(pane);
    else renderAuditPane(pane, reports);
  }

  function renderWizard(pane, rootBody) {
    const d = wizardState.discovery;
    const w = wizardState.website;
    const sync = wizardState.syncResult;
    const test = wizardState.testResult;

    pane.innerHTML = `
      <div class="card card-pad">
        <h3>6-Step Zero-Config Website Connection Flow</h3>
        <p class="muted" style="margin-bottom:14px">Add Website URL → Detect Compatible Connector → Approve Connection → Auto-Sync Info &amp; Menus → Test Integration → Publish on Rasviyo</p>

        <div class="grid-2" style="gap:16px">
          <div class="card card-pad" style="background:var(--canvas)">
            <h4>Step 1 &amp; 2 — Website URL &amp; Auto-Discovery</h4>
            <div class="field">
              <label>Restaurant Website URL <span class="req">*</span></label>
              <input id="rcUrlInput" value="${esc(wizardState.websiteUrl)}" placeholder="https://order.myrestaurant.in" />
            </div>
            <button class="btn sm" id="rcDiscoverBtn">Detect Compatible Connector</button>
            ${d ? `
              <div style="margin-top:12px;padding:10px;border-radius:8px;border:1px solid var(--line);background:#fff">
                <div><strong>Status:</strong> ${d.compatible ? '<span class="badge success">Compatible Rasviyo Connect SDK</span>' : '<span class="badge warning">Custom / Incompatible — Use SDK or AI Onboarding</span>'}</div>
                <div class="muted" style="margin-top:4px">Mode: <strong>${esc(d.connectionMode)}</strong> ${d.manifest ? `· Runtime: <strong>${esc(d.manifest.platformType)}</strong>` : ''}</div>
                <p class="muted" style="font-size:12px;margin-top:6px">${esc(d.authorizationNotice)}</p>
                ${d.missingCapabilities?.length ? `<div style="margin-top:6px"><strong>Missing:</strong> ${d.missingCapabilities.map((c) => `<span class="badge danger">${esc(c)}</span>`).join(' ')}</div>` : ''}
              </div>
            ` : ''}
          </div>

          <div class="card card-pad" style="background:var(--canvas)">
            <h4>Step 3 — Secure Merchant Authorization</h4>
            <div class="field">
              <label>Merchant / Brand Name <span class="req">*</span></label>
              <input id="rcNameInput" value="${esc(d?.manifest?.merchantName || w?.merchantName || '')}" placeholder="e.g. Royal Spice Kitchen Hub" />
            </div>
            <div class="field">
              <label>Authorized API Secret (Encrypted AES-256-GCM) <span class="req">*</span></label>
              <input id="rcSecretInput" type="password" placeholder="Paste restaurant RASVIYO_CONNECT_SECRET (min 8 chars)" />
            </div>
            <div class="field">
              <label>Connection Mode</label>
              <select id="rcModeInput">
                <option value="SDK_STANDARD" ${d?.connectionMode === 'SDK_STANDARD' ? 'selected' : ''}>Independent Restaurant Website (SDK)</option>
                <option value="MULTI_TENANT_HUB" ${d?.connectionMode === 'MULTI_TENANT_HUB' ? 'selected' : ''}>Multi-Tenant Restaurant Hub (10+ Sites on 1 Backend)</option>
                <option value="CUSTOM_AI_MAPPED" ${d?.connectionMode === 'CUSTOM_AI_MAPPED' ? 'selected' : ''}>Custom / AI-Mapped API</option>
              </select>
            </div>
            <button class="btn sm" id="rcAuthorizeBtn">Approve &amp; Authorize Connection</button>
          </div>
        </div>

        ${w ? `
          <div class="card card-pad" style="margin-top:16px;border-color:var(--primary)">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
              <div>
                <h4>Active Connection: ${esc(w.merchantName)} (${esc(w.id)})</h4>
                <div class="muted">Lifecycle: <strong>${esc(w.lifecycleState)}</strong> · Webhook URL: <code>${esc(w.webhookCallbackUrl)}</code> · Secret: <code>${esc(w.webhookSecretMasked)}</code></div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn secondary sm" id="rcStepSyncBtn">Step 4: Auto-Sync Info &amp; Menus</button>
                <button class="btn secondary sm" id="rcStepTestBtn">Step 5: Test Integration</button>
                <button class="btn sm" id="rcStepPublishBtn">${w.published ? 'Published ✓ (Pause)' : 'Step 6: Publish on Rasviyo'}</button>
              </div>
            </div>
            ${sync ? `<p style="margin-top:10px" class="badge success">Synced ${sync.restaurantsSynced} restaurants, ${sync.branchesSynced} branches, ${sync.categoriesSynced} categories, ${sync.itemsSynced} items (${sync.latencyMs}ms)</p>` : ''}
            ${test ? `<p style="margin-top:8px" class="badge ${test.passed ? 'success' : 'danger'}">Test ${test.passed ? 'PASSED' : 'FAILED'} — Health ${test.healthCheck.latencyMs}ms · ${esc(test.quoteCheck.message)}</p>` : ''}
          </div>
        ` : ''}
      </div>
    `;

    pane.querySelector('#rcDiscoverBtn').onclick = async () => {
      const url = pane.querySelector('#rcUrlInput').value.trim();
      if (!url) return kkToast('Enter a valid website URL first.', 'error');
      wizardState.websiteUrl = url;
      try {
        wizardState.discovery = await adminApi('/admin/connect/discover', { method: 'POST', body: { websiteUrl: url } });
        kkToast(wizardState.discovery.compatible ? 'Compatible Rasviyo Connect SDK detected!' : 'No SDK manifest found — review missing capabilities or use AI Onboarding.');
        renderWizard(pane, rootBody);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };

    pane.querySelector('#rcAuthorizeBtn').onclick = async () => {
      const websiteUrl = pane.querySelector('#rcUrlInput').value.trim();
      const merchantName = pane.querySelector('#rcNameInput').value.trim();
      const apiSecret = pane.querySelector('#rcSecretInput').value.trim();
      const connectionMode = pane.querySelector('#rcModeInput').value;
      if (!websiteUrl || !apiSecret) return kkToast('Website URL and authorized API secret are required.', 'error');
      try {
        const res = await adminApi('/admin/connect/websites', {
          method: 'POST',
          body: { websiteUrl, merchantName: merchantName || undefined, apiSecret, connectionMode },
        });
        wizardState.website = res.website;
        wizardState.syncResult = null;
        wizardState.testResult = null;
        kkToast(`Authorized ${res.website.merchantName}! Proceed to Step 4 (Auto-Sync).`);
        renderWizard(pane, rootBody);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };

    if (w) {
      pane.querySelector('#rcStepSyncBtn').onclick = async () => {
        try {
          wizardState.syncResult = await adminApi(`/admin/connect/websites/${w.id}/sync`, { method: 'POST', body: { syncType: 'FULL' } });
          kkToast(`Synced ${wizardState.syncResult.itemsSynced} food items!`);
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
      pane.querySelector('#rcStepTestBtn').onclick = async () => {
        try {
          wizardState.testResult = await adminApi(`/admin/connect/websites/${w.id}/test`, { method: 'POST' });
          kkToast(wizardState.testResult.passed ? 'Live integration test passed!' : 'Integration test failed.', wizardState.testResult.passed ? 'info' : 'error');
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
      pane.querySelector('#rcStepPublishBtn').onclick = async () => {
        try {
          const res = await adminApi(`/admin/connect/websites/${w.id}/publish`, { method: 'POST', body: { published: !w.published } });
          wizardState.website = res.website;
          kkToast(res.website.published ? 'Published live on Rasviyo Web & Mobile App!' : 'Website paused.');
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    }
  }

  function renderWebsitesTable(pane, websites, rootBody) {
    pane.innerHTML = `
      <div class="card card-pad">
        <h3>Connected Restaurant Websites (${websites.length})</h3>
        ${websites.length === 0 ? '<p class="muted">No websites connected yet. Use the One-Click Connect Wizard to onboard your first website or multi-tenant hub.</p>' : `
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr><th>Merchant &amp; URL</th><th>Mode</th><th>Lifecycle</th><th>Synced</th><th>Health</th><th>Orders</th><th>Actions</th></tr>
              </thead>
              <tbody>
                ${websites.map((w) => `
                  <tr>
                    <td><strong>${esc(w.merchantName)}</strong><br><span class="muted" style="font-size:12px">${esc(w.websiteUrl)}</span></td>
                    <td><span class="badge info">${esc(w.connectionMode)}</span></td>
                    <td><span class="badge ${w.published ? 'success' : w.lifecycleState === 'DEGRADED' ? 'danger' : 'warning'}">${esc(w.lifecycleState)}</span></td>
                    <td>${w.syncedRestaurantsCount} rest · ${w.syncedItemsCount} items</td>
                    <td>${w.healthScore}% (${w.avgLatencyMs}ms)</td>
                    <td>${w.totalOrdersRouted}</td>
                    <td style="white-space:nowrap">
                      <button class="btn secondary sm" data-sync="${w.id}">Sync</button>
                      <button class="btn secondary sm" data-test="${w.id}">Test</button>
                      <button class="btn sm" data-pub="${w.id}" data-next="${!w.published}">${w.published ? 'Pause' : 'Publish'}</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    pane.querySelectorAll('[data-sync]').forEach((b) => {
      b.onclick = async () => {
        try {
          const r = await adminApi(`/admin/connect/websites/${b.dataset.sync}/sync`, { method: 'POST' });
          kkToast(`Synced ${r.itemsSynced} items`);
          renderConnectHub(rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });
    pane.querySelectorAll('[data-test]').forEach((b) => {
      b.onclick = async () => {
        try {
          const r = await adminApi(`/admin/connect/websites/${b.dataset.test}/test`, { method: 'POST' });
          kkToast(r.passed ? `Health OK (${r.healthCheck.latencyMs}ms)` : 'Test failed');
          renderConnectHub(rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });
    pane.querySelectorAll('[data-pub]').forEach((b) => {
      b.onclick = async () => {
        try {
          await adminApi(`/admin/connect/websites/${b.dataset.pub}/publish`, { method: 'POST', body: { published: b.dataset.next === 'true' } });
          kkToast('Publication status updated');
          renderConnectHub(rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });
  }

  function renderAiStudio(pane) {
    pane.innerHTML = `
      <div class="grid-2" style="gap:16px">
        <div class="card card-pad">
          <h4>AI-Assisted Onboarding (Authorized API Docs)</h4>
          <p class="muted" style="font-size:12px">For custom/incompatible websites without the SDK: paste authorized OpenAPI JSON or endpoint list to detect capabilities &amp; gaps.</p>
          <div class="field"><label>Website URL</label><input id="aiDocUrl" value="https://api.custombistro.in" /></div>
          <div class="field"><label>Merchant Name</label><input id="aiDocName" value="Custom Bistro" /></div>
          <div class="field"><label>Authorized API Spec / Endpoints</label><textarea id="aiDocSpec" rows="4">GET /v1/restaurants\nGET /v1/menus\nPOST /v1/quotes\nPOST /v1/orders\nGET /v1/orders/{id}</textarea></div>
          <button class="btn sm" id="aiRunDocBtn">Analyze with AI</button>
          <pre id="aiDocOut" style="margin-top:10px;max-height:220px;overflow:auto;font-size:11px;background:#f8f6f3;padding:10px;border-radius:8px">${wizardState.aiDocResult ? esc(JSON.stringify(wizardState.aiDocResult, null, 2)) : 'Results will appear here...'}</pre>
        </div>

        <div class="card card-pad">
          <h4>AI Field Mapping &amp; Error Diagnosis</h4>
          <div class="field"><label>Sample Restaurant Menu Item JSON</label><textarea id="aiSampleJson" rows="4">{"dish_id":"d101","dish_name":"Paneer Tikka","sale_price":295,"is_available":true,"stock_qty":14,"food_type":"veg","img_url":"https://cdn.site/paneer.jpg"}</textarea></div>
          <button class="btn sm" id="aiRunMapBtn">Auto-Generate Field Mappings</button>
          <div class="field" style="margin-top:12px"><label>Paste Sync / Order Error Message</label><input id="aiErrInput" value="HTTP 409 STALE_PRICE: Price changed on restaurant POS" /></div>
          <button class="btn secondary sm" id="aiRunErrBtn">Diagnose Sync Error</button>
          <pre id="aiMapOut" style="margin-top:10px;max-height:220px;overflow:auto;font-size:11px;background:#f8f6f3;padding:10px;border-radius:8px">${wizardState.aiMapResult || wizardState.aiErrResult ? esc(JSON.stringify(wizardState.aiMapResult || wizardState.aiErrResult, null, 2)) : 'Mapping or diagnosis output will appear here...'}</pre>
        </div>
      </div>
    `;

    pane.querySelector('#aiRunDocBtn').onclick = async () => {
      try {
        const res = await adminApi('/admin/connect/ai/analyze-docs', {
          method: 'POST',
          body: {
            websiteUrl: pane.querySelector('#aiDocUrl').value.trim(),
            merchantName: pane.querySelector('#aiDocName').value.trim(),
            openApiSpec: pane.querySelector('#aiDocSpec').value,
          },
        });
        wizardState.aiDocResult = res;
        pane.querySelector('#aiDocOut').textContent = JSON.stringify(res, null, 2);
      } catch (e) { kkToast(e.message, 'error'); }
    };

    pane.querySelector('#aiRunMapBtn').onclick = async () => {
      try {
        const samplePayload = JSON.parse(pane.querySelector('#aiSampleJson').value);
        const res = await adminApi('/admin/connect/ai/suggest-mappings', {
          method: 'POST',
          body: { entityType: 'MENU_ITEM', samplePayload },
        });
        wizardState.aiMapResult = res;
        pane.querySelector('#aiMapOut').textContent = JSON.stringify(res, null, 2);
      } catch (e) { kkToast(e.message, 'error'); }
    };

    pane.querySelector('#aiRunErrBtn').onclick = async () => {
      try {
        const res = await adminApi('/admin/connect/ai/diagnose-error', {
          method: 'POST',
          body: { message: pane.querySelector('#aiErrInput').value },
        });
        wizardState.aiErrResult = res;
        pane.querySelector('#aiMapOut').textContent = JSON.stringify(res, null, 2);
      } catch (e) { kkToast(e.message, 'error'); }
    };
  }

  function renderSdkDocs(pane) {
    pane.innerHTML = `
      <div class="card card-pad">
        <h3>Drop-In Reusable SDK (@rasviyo/connect-sdk)</h3>
        <p class="muted">Install once on any Node.js, Next.js, or Laravel restaurant website (or once on a shared Multi-Tenant Backend serving 10+ websites) to enable zero-config discovery at <code>/.well-known/rasviyo-connect.json</code>.</p>
        <h4>Node.js / Express / Next.js</h4>
        <pre style="background:#1c1917;color:#f5f5f4;padding:14px;border-radius:8px;overflow:auto;font-size:12px">import { createRasviyoConnectHandler } from '@rasviyo/connect-sdk';

const connect = createRasviyoConnectHandler({
  merchantName: 'Royal Kitchen Hub',
  websiteUrl: 'https://order.royalkitchen.in',
  platformType: 'nextjs', // or 'node-express'
  mode: 'MULTI_TENANT_HUB', // ONE integration for 10+ restaurants!
  apiSecret: process.env.RASVIYO_CONNECT_SECRET!,
  getCatalog: async ({ tenantId }) => loadRestaurantCatalogFromDb(tenantId),
  getQuote: async (req) => computeLivePriceAndStock(req),
  createOrder: async (req) => insertOrderAndPrintKot(req),
  onPosOrder: async (req, res) => pushToExistingPos(res.posTicketId),
  onKitchenTvOrder: async (req, res) => broadcastToKitchenDisplay(res.kdsTicketId),
  getOrderStatus: async (id) => fetchOrderTracking(id),
  cancelOrder: async (id, reason) => cancelInKitchen(id, reason),
});
// Mount connect.nodeListener (Express/Node) or export connect.nextJsHandler (Next.js App Router)</pre>
        <h4 style="margin-top:14px">Laravel (PHP)</h4>
        <p class="muted">Copy <code>packages/rasviyo-connect-sdk/adapters/laravel/RasviyoConnectController.php</code> into <code>app/Http/Controllers/RasviyoConnect/</code> and set <code>RASVIYO_CONNECT_SECRET</code> in <code>.env</code>.</p>
      </div>
    `;
  }

  function renderAuditPane(pane, reports) {
    const audits = reports.recentAudits || [];
    pane.innerHTML = `
      <div class="card card-pad">
        <h3>Integration Audit History &amp; Recent Sync Jobs</h3>
        ${audits.length === 0 ? '<p class="muted">No Rasviyo Connect audit events recorded yet.</p>' : `
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Time</th><th>Action</th><th>Actor</th><th>Summary</th></tr></thead>
              <tbody>
                ${audits.map((a) => `<tr><td>${esc(a.createdAt)}</td><td><span class="badge info">${esc(a.action)}</span></td><td>${esc(a.actorId)}</td><td>${esc(a.summary)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  registerScreens({ 'rasviyo-connect': renderConnectHub });
})();
