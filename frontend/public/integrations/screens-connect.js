/* ==================== RASVIYO AI CONNECT — AUTONOMOUS UNIVERSAL CONTROL CENTER ==================== */
(function () {
  const { api: adminApi, esc, money, toast: kkToast, registerScreens } = window.KKIntegrations;

  const V4_MODES = [
    { id: '', label: 'Auto-Detect (Recommended)' },
    { id: 'NATIVE_SDK', label: 'Native SDK (Auto Pairing)' },
    { id: 'SHARED_BACKEND', label: 'Shared Backend (Khana Khajana)' },
    { id: 'OFFICIAL_MCP', label: 'Official MCP (Swiggy)' },
    { id: 'REST_API', label: 'REST API' },
    { id: 'GRAPHQL_API', label: 'GraphQL API' },
    { id: 'WOOCOMMERCE', label: 'WooCommerce' },
    { id: 'SHOPIFY', label: 'Shopify' },
    { id: 'JSON_FEED', label: 'JSON Menu Feed' },
    { id: 'CSV_FEED', label: 'CSV Menu Feed' },
    { id: 'AI_ASSISTED', label: 'AI Custom Connector' },
    { id: 'REFERRAL_ONLY', label: 'Referral / Browse-Only' },
  ];

  const V4_AUTH_METHODS = [
    { id: '', label: 'Auto-Select (Recommended)' },
    { id: 'NATIVE_PAIRING', label: 'Native Auto Pairing' },
    { id: 'API_KEY', label: 'API Key' },
    { id: 'API_KEY_AND_SECRET', label: 'API Key + Secret' },
    { id: 'BEARER_TOKEN', label: 'Bearer Token' },
    { id: 'OAUTH2', label: 'OAuth 2.0' },
    { id: 'OAUTH2_PKCE', label: 'OAuth 2.1 + PKCE' },
    { id: 'SIGNED_REQUEST', label: 'Signed Request (HMAC)' },
    { id: 'SERVICE_ACCOUNT', label: 'Service Account' },
    { id: 'NONE', label: 'No Auth (Public Authorised Feed)' },
  ];

  const LIVE_STAGE_LABELS = [
    { key: 'ANALYZING_WEBSITE', label: 'Analyzing website' },
    { key: 'DETECTING_TECHNOLOGY', label: 'Detecting technology' },
    { key: 'SEARCHING_COMPATIBLE_CONNECTORS', label: 'Searching compatible connectors' },
    { key: 'CHECKING_AUTHORIZATION', label: 'Checking authorization' },
    { key: 'DISCOVERING_CAPABILITIES', label: 'Discovering capabilities' },
    { key: 'MAPPING_DATA', label: 'Mapping data' },
    { key: 'IMPORTING_RESTAURANT', label: 'Importing restaurant' },
    { key: 'IMPORTING_MENU', label: 'Importing menu' },
    { key: 'VALIDATING_DATA', label: 'Validating data' },
    { key: 'TESTING_SUPPORTED_ORDERING', label: 'Testing supported ordering' },
    { key: 'ACTIVATING_SYNCHRONIZATION', label: 'Activating synchronization' },
    { key: 'CONNECTION_COMPLETED', label: 'Connection completed' },
  ];

  const CONTROL_TABS = [
    { id: 'ai-connect', icon: '✨', label: 'AI Connect' },
    { id: 'restaurants', icon: '🍽️', label: 'Connected Restaurants' },
    { id: 'registry', icon: '🔌', label: 'Connector Registry' },
    { id: 'ai', icon: '🤖', label: 'AI Assistant' },
    { id: 'sync', icon: '🔄', label: 'Synchronization' },
    { id: 'orders', icon: '📦', label: 'Order Routing' },
    { id: 'health', icon: '💚', label: 'Connection Health' },
    { id: 'vault', icon: '🔒', label: 'Authorization Vault' },
    { id: 'sdk', icon: '🧩', label: 'SDK Setup' },
    { id: 'logs', icon: '📜', label: 'Activity Logs' },
  ];

  function levelBadge(level, label) {
    const n = Number(level ?? 0);
    const cls = n >= 6 ? 'lvl-high' : n >= 4 ? 'lvl-mid' : n >= 2 ? 'lvl-cat' : 'lvl-low';
    return `<span class="rc-level-pill ${cls}">LEVEL ${n}${label ? ` · ${esc(label)}` : ''}</span>`;
  }

  function statusPill(status) {
    const label = String(status || 'READY').replace(/_/g, ' ');
    let cls = 'warning';
    if (['COMPLETED', 'CONNECTED', 'NATIVE_CONNECTOR_AVAILABLE', 'PROVIDER_DETECTED', 'RECOVERED', 'DONE', 'GRANTED'].includes(status)) cls = 'success';
    else if (['FAILED', 'CONNECTION_TEST_FAILED', 'PROVIDER_ACCESS_DENIED', 'TEMPORARILY_UNAVAILABLE', 'RATE_LIMITED', 'DISCONNECTED', 'ESCALATED_TO_HUMAN', 'REVOKED'].includes(status)) cls = 'danger';
    else if (['RUNNING', 'IN_PROGRESS', 'DETECTING', 'SCHEDULED_RETRY'].includes(status)) cls = 'info';
    return `<span class="badge ${cls}">${esc(label)}</span>`;
  }

  function inferWebsiteLevel(w, runs) {
    const matchedRun = (runs || []).find((r) => r.websiteId === w.id || r.websiteUrl === w.websiteUrl);
    if (matchedRun && matchedRun.connectionLevel != null) {
      return { level: matchedRun.connectionLevel, label: matchedRun.connectionLevelLabel || '' };
    }
    const mode = w.integrationMode || w.connectionMode;
    if (mode === 'SHARED_BACKEND' && w.orderingSupported) return { level: 7, label: 'Full Native POS, Kitchen & Marketplace' };
    if (w.orderingSupported && w.capabilities?.orderStatus) return { level: 6, label: 'Complete Order Lifecycle Sync' };
    if (w.orderingSupported) return { level: 5, label: 'Authorized Order Creation Verified' };
    if (w.capabilities?.liveQuote) return { level: 4, label: 'Live Quotation & Availability' };
    if (w.syncedItemsCount > 0 && w.syncIntervalMinutes) return { level: 3, label: 'Menu Synchronization Enabled' };
    if (w.syncedItemsCount > 0) return { level: 2, label: 'Authorized Catalogue Imported' };
    if (w.merchantName) return { level: 1, label: 'Restaurant Profile Available' };
    return { level: 0, label: 'Website Detected' };
  }

  let state = {
    activeTab: 'ai-connect',
    websiteUrl: '',
    isConnecting: false,
    pendingStepIdx: 0,
    currentRun: null,
    autonomousOverview: null,
    websites: [],
    reports: null,
    providers: [],
    enterpriseConnectors: [],
    syncOps: null,
    operations: null,
    aiConfig: null,
    aiDocResult: null,
    aiMapResult: null,
    aiAdapterResult: null,
    aiTestResult: null,
    aiValResult: null,
    aiErrResult: null,
    filterSearch: '',
    filterMode: '',
    activeSdkLang: 'node',
    backendNeedsRestart: false,
  };

  async function renderConnectHub(body) {
    let websitesRes = { total: 0, websites: [] };
    let reports = {
      summary: {
        totalConnectedWebsites: 0,
        publishedWebsites: 0,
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
      const [wRes, repRes, provRes, opsRes, aiCfg, autoRes, entConnRes, syncRes] = await Promise.all([
        adminApi('/admin/connect/websites?pageSize=200'),
        adminApi('/admin/connect/reports'),
        adminApi('/admin/connect/providers').catch(() => null),
        adminApi('/admin/connect/operations').catch(() => null),
        adminApi('/admin/connect/ai/config').catch(() => null),
        adminApi('/admin/connect/autonomous/runs').catch(() => null),
        adminApi('/admin/connect/connectors').catch(() => null),
        adminApi('/admin/connect/sync/overview').catch(() => null),
      ]);
      websitesRes = wRes;
      reports = repRes;
      state.websites = websitesRes.websites || [];
      state.reports = reports;
      state.providers = provRes?.providers || [];
      state.operations = opsRes;
      state.aiConfig = aiCfg;
      state.autonomousOverview = autoRes;
      state.enterpriseConnectors = entConnRes?.connectors || [];
      state.syncOps = syncRes;
      state.backendNeedsRestart = !autoRes;
      if (!state.currentRun && autoRes?.recentRuns?.length) {
        state.currentRun = autoRes.recentRuns[0];
      }
    } catch (e) {
      body.innerHTML = `<div class="card card-pad"><h3>Rasviyo AI Connect Unavailable</h3><p class="muted">${esc(e.message)}</p></div>`;
      return;
    }

    const s = reports.summary;
    const websites = state.websites;
    const openErrors = (state.operations?.integrationErrors || []).filter((e) => e.status === 'OPEN').length;
    const healCount = state.autonomousOverview?.recentSelfHealingEvents?.length || 0;

    body.innerHTML = `
      <div class="rc-header">
        <div>
          <div class="rc-kicker">RASVIYO AI CONNECT · AUTONOMOUS INTEGRATION ENGINE</div>
          <h2 style="margin:2px 0 0;font-size:24px;font-family:'Plus Jakarta Sans',sans-serif;letter-spacing:-0.02em">Platform Integrations Control Center</h2>
          <p class="muted" style="margin:4px 0 0;font-size:13px">Enter a restaurant website URL. Discovery, connector selection, authorization, catalogue import, verification, and sync run automatically.</p>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          ${websites.length > 0 ? `<button class="btn secondary sm" id="rcBulkSyncBtn">Sync All (${websites.length})</button>` : ''}
          <button class="btn sm" id="rcRefreshBtn">Refresh</button>
        </div>
      </div>

      ${
        state.backendNeedsRestart
          ? `<div class="rc-notice-bar warn">
               <strong>Backend update ready:</strong> Restart the backend server (<code>npm run dev</code>) to activate the Autonomous URL-First endpoints.
             </div>`
          : ''
      }

      <div class="rc-kpi-grid">
        <div class="rc-kpi-card">
          <div class="rc-kpi-icon orange">🌐</div>
          <div>
            <div class="rc-kpi-lbl">Connected Restaurants</div>
            <div class="rc-kpi-val">${s.totalConnectedWebsites}</div>
            <div class="rc-kpi-sub">${s.publishedWebsites} live · ${state.enterpriseConnectors.length || 23} reusable connectors</div>
          </div>
        </div>
        <div class="rc-kpi-card">
          <div class="rc-kpi-icon emerald">🍽️</div>
          <div>
            <div class="rc-kpi-lbl">Imported Menu</div>
            <div class="rc-kpi-val">${s.totalSyncedFoodItems}</div>
            <div class="rc-kpi-sub">${s.totalSyncedRestaurants} brands · ${s.coveredCitiesCount} cities</div>
          </div>
        </div>
        <div class="rc-kpi-card">
          <div class="rc-kpi-icon blue">🧾</div>
          <div>
            <div class="rc-kpi-lbl">Marketplace Orders</div>
            <div class="rc-kpi-val">${s.totalRoutedOrders}</div>
            <div class="rc-kpi-sub">${money(s.totalGmvMinor)} routed</div>
          </div>
        </div>
        <div class="rc-kpi-card">
          <div class="rc-kpi-icon ${s.avgHealthScore >= 80 ? 'emerald' : 'amber'}">💚</div>
          <div>
            <div class="rc-kpi-lbl">Connection Health</div>
            <div class="rc-kpi-val">${s.avgHealthScore}%</div>
            <div class="rc-kpi-sub">${s.avgLatencyMs}ms avg · ${openErrors} alerts · ${healCount} healed</div>
          </div>
        </div>
      </div>

      <div class="rc-tabs rc-tabs-10" role="tablist">
        ${CONTROL_TABS.map((t) => {
          let count = '';
          if (t.id === 'restaurants') count = String(websites.length);
          else if (t.id === 'registry') count = String(state.enterpriseConnectors.length || state.providers.length);
          else if (t.id === 'health' && openErrors) count = String(openErrors);
          return `<button type="button" role="tab" class="rc-tab ${state.activeTab === t.id ? 'active' : ''}" data-rctab="${t.id}"><span class="rc-tab-ic">${t.icon}</span><span>${esc(t.label)}</span>${count ? `<span class="rc-tab-cnt">${count}</span>` : ''}</button>`;
        }).join('')}
      </div>

      <div id="rcTabPane"></div>
    `;

    body.querySelector('#rcRefreshBtn').onclick = () => renderConnectHub(body);
    const bulkBtn = body.querySelector('#rcBulkSyncBtn');
    if (bulkBtn) {
      bulkBtn.onclick = async () => {
        try {
          const res = await adminApi('/admin/connect/websites/bulk-sync', { method: 'POST', body: { concurrency: 10 } });
          kkToast(`Synchronized ${res.succeeded}/${res.requested} connected restaurants`);
          renderConnectHub(body);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    }
    body.querySelectorAll('[data-rctab]').forEach((btn) => {
      btn.onclick = () => {
        state.activeTab = btn.dataset.rctab;
        renderConnectHub(body);
      };
    });

    const pane = body.querySelector('#rcTabPane');
    if (state.activeTab === 'ai-connect') renderAutonomousConnectTab(pane, body);
    else if (state.activeTab === 'restaurants') renderConnectedRestaurantsTab(pane, body);
    else if (state.activeTab === 'registry') renderConnectorRegistryTab(pane, body);
    else if (state.activeTab === 'ai') renderAiStudio(pane);
    else if (state.activeTab === 'sync') renderSynchronizationTab(pane, body);
    else if (state.activeTab === 'orders') renderOrderRoutingTab(pane, body);
    else if (state.activeTab === 'health') renderConnectionHealthTab(pane, body);
    else if (state.activeTab === 'vault') renderAuthorizationVaultTab(pane, body);
    else if (state.activeTab === 'sdk') renderSdkDocs(pane);
    else renderActivityLogsTab(pane);
  }

  /* ==================== TAB 1: URL-FIRST AUTONOMOUS AI CONNECT ==================== */
  function renderAutonomousConnectTab(pane, rootBody) {
    const run = state.currentRun;
    const stages = run?.stages || [];
    const doneCount = stages.filter((s) => s.status === 'DONE' || s.status === 'SKIPPED').length;
    const progressPct = state.isConnecting
      ? Math.min(92, Math.max(10, Math.round(((state.pendingStepIdx + 1) / LIVE_STAGE_LABELS.length) * 100)))
      : stages.length
        ? Math.round((doneCount / stages.length) * 100)
        : 0;

    pane.innerHTML = `
      <div class="card rc-auto-hero">
        <div class="rc-auto-hero-top">
          <div>
            <div class="rc-auto-pill">✨ ZERO-CONFIGURATION URL-FIRST ONBOARDING</div>
            <h3 class="rc-auto-title">Connect any restaurant with just its website URL</h3>
            <p class="muted" style="margin:4px 0 0;font-size:13.5px;max-width:680px">
              No connector, auth protocol, API endpoint, or mapping dropdowns required. Rasviyo automatically discovers technology, checks authorization, imports the menu, verifies ordering, and activates sync.
            </p>
          </div>
        </div>

        <div class="rc-url-bar rc-url-bar-lg">
          <span class="rc-url-ic">🌐</span>
          <input
            id="rcAutoUrlInput"
            class="rc-url-input"
            type="url"
            placeholder="https://restaurant-website.com"
            value="${esc(state.websiteUrl || run?.websiteUrl || '')}"
            ${state.isConnecting ? 'disabled' : ''}
          />
          <button class="btn primary rc-url-btn" id="rcStartAutoBtn" ${state.isConnecting ? 'disabled' : ''}>
            ${state.isConnecting ? '<span class="rc-spinner"></span> Connecting…' : 'Start Automatic Connection →'}
          </button>
        </div>

        <div class="rc-quick-strip">
          <span class="muted" style="font-size:12px;font-weight:600">Try instantly:</span>
          <button type="button" class="rc-quick-chip" data-preset="${esc(window.location.origin)}">🏠 Local Khana Khajana Hub</button>
          <button type="button" class="rc-quick-chip" data-preset="https://www.swiggy.com">🧡 Swiggy Official MCP</button>
          <button type="button" class="rc-quick-chip" data-preset="https://demo-woo-kitchen.example.com">🛒 WooCommerce Restaurant</button>
          <button type="button" class="rc-quick-chip" data-preset="https://demo-shopify-bakery.example.com">🛍️ Shopify Food Store</button>
        </div>

        <details class="rc-adv-details" id="rcAdvDetails">
          <summary class="rc-adv-summary">⚙️ Advanced Settings <span class="muted" style="font-weight:500">(Optional — leave untouched for automatic mode)</span></summary>
          <div class="rc-adv-body">
            <div class="grid-2">
              <div>
                <label class="field-lbl" for="rcAdvName">Restaurant Name Override</label>
                <input id="rcAdvName" class="input" placeholder="Auto-detected from website" />
              </div>
              <div>
                <label class="field-lbl" for="rcAdvMode">Integration Mode Override</label>
                <select id="rcAdvMode" class="input">
                  ${V4_MODES.map((m) => `<option value="${m.id}">${esc(m.label)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="field-lbl" for="rcAdvAuth">Auth Protocol Override</label>
                <select id="rcAdvAuth" class="input">
                  ${V4_AUTH_METHODS.map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="field-lbl" for="rcAdvFeed">Authorized Feed URL (JSON / CSV / XML)</label>
                <input id="rcAdvFeed" class="input" placeholder="https://restaurant.com/menu-feed.json" />
              </div>
              <div>
                <label class="field-lbl" for="rcAdvApiKey">API Key / Consumer Key / Bearer Token</label>
                <input id="rcAdvApiKey" class="input" type="password" placeholder="Only if merchant pre-issued a key" />
              </div>
              <div>
                <label class="field-lbl" for="rcAdvApiSecret">API Secret / Consumer Secret</label>
                <input id="rcAdvApiSecret" class="input" type="password" placeholder="Encrypted with AES-256-GCM" />
              </div>
              <div>
                <label class="field-lbl" for="rcAdvCatalogEp">Custom Catalog / GraphQL Endpoint</label>
                <input id="rcAdvCatalogEp" class="input" placeholder="/api/menu or /graphql" />
              </div>
              <div>
                <label class="field-lbl" for="rcAdvOrderEp">Custom Order Endpoint</label>
                <input id="rcAdvOrderEp" class="input" placeholder="/api/orders" />
              </div>
            </div>
            <label class="rc-adv-check">
              <input type="checkbox" id="rcAdvAutoPublish" />
              <span>Automatically publish to Rasviyo Marketplace when merchant approval policy allows</span>
            </label>
          </div>
        </details>
      </div>

      ${
        state.isConnecting
          ? `
        <div class="card rc-progress-card">
          <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px">
            <div class="row" style="gap:10px;align-items:center">
              <span class="rc-spinner dark"></span>
              <strong>Running Autonomous Connection Engine…</strong>
            </div>
            <span class="badge info">${progressPct}%</span>
          </div>
          <div class="rc-progress-track"><div class="rc-progress-fill rc-progress-anim" style="width:${progressPct}%"></div></div>
          <div class="rc-stage-grid" style="margin-top:14px">
            ${LIVE_STAGE_LABELS.map((st, idx) => {
              const cls = idx < state.pendingStepIdx ? 'done' : idx === state.pendingStepIdx ? 'active' : 'pending';
              return `<div class="rc-stage-item ${cls}"><span class="rc-stage-dot"></span><span>${esc(st.label)}</span></div>`;
            }).join('')}
          </div>
        </div>
      `
          : ''
      }

      ${!state.isConnecting && run ? renderAutonomousRunResult(run) : ''}
    `;

    // Bind quick presets
    pane.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.onclick = () => {
        const inp = pane.querySelector('#rcAutoUrlInput');
        inp.value = btn.dataset.preset;
        state.websiteUrl = btn.dataset.preset;
        inp.focus();
      };
    });

    const startAuto = async () => {
      const urlVal = pane.querySelector('#rcAutoUrlInput').value.trim();
      if (!urlVal) {
        kkToast('Enter a restaurant website URL first', 'error');
        return;
      }
      state.websiteUrl = urlVal;

      const overrides = {};
      const mName = pane.querySelector('#rcAdvName')?.value?.trim();
      const mMode = pane.querySelector('#rcAdvMode')?.value?.trim();
      const mAuth = pane.querySelector('#rcAdvAuth')?.value?.trim();
      const mFeed = pane.querySelector('#rcAdvFeed')?.value?.trim();
      const mKey = pane.querySelector('#rcAdvApiKey')?.value?.trim();
      const mSecret = pane.querySelector('#rcAdvApiSecret')?.value?.trim();
      const mCat = pane.querySelector('#rcAdvCatalogEp')?.value?.trim();
      const mOrd = pane.querySelector('#rcAdvOrderEp')?.value?.trim();
      const mPub = Boolean(pane.querySelector('#rcAdvAutoPublish')?.checked);

      if (mName) overrides.merchantName = mName;
      if (mMode) overrides.integrationMode = mMode;
      if (mAuth) overrides.authMethod = mAuth;
      if (mFeed) overrides.feedUrl = mFeed;
      if (mKey) {
        overrides.apiKey = mKey;
        if (mAuth === 'BEARER_TOKEN') overrides.bearerToken = mKey;
        if (mAuth === 'OAUTH2' || mAuth === 'OAUTH2_PKCE') overrides.oauthAccessToken = mKey;
      }
      if (mSecret) overrides.apiSecret = mSecret;
      if (mCat || mOrd) {
        overrides.customEndpoints = { ...(mCat ? { catalog: mCat } : {}), ...(mOrd ? { orders: mOrd } : {}) };
      }
      if (mPub) overrides.autoPublish = true;

      state.isConnecting = true;
      state.pendingStepIdx = 0;
      renderAutonomousConnectTab(pane, rootBody);

      const ticker = setInterval(() => {
        if (!state.isConnecting) {
          clearInterval(ticker);
          return;
        }
        state.pendingStepIdx = Math.min(LIVE_STAGE_LABELS.length - 2, state.pendingStepIdx + 1);
        const fill = pane.querySelector('.rc-progress-fill');
        if (fill) fill.style.width = `${Math.min(92, Math.round(((state.pendingStepIdx + 1) / LIVE_STAGE_LABELS.length) * 100))}%`;
      }, 280);

      try {
        const payload = { websiteUrl: urlVal, ...(Object.keys(overrides).length ? { overrides } : {}) };
        const res = await adminApi('/admin/connect/autonomous/start', { method: 'POST', body: payload });
        clearInterval(ticker);
        state.isConnecting = false;
        state.currentRun = res;
        if (res.status === 'COMPLETED') {
          kkToast(`Connected ${res.profile?.name?.value || urlVal} — LEVEL ${res.connectionLevel ?? 0}`);
        } else if (res.status === 'AUTHORIZATION_REQUIRED') {
          kkToast('Discovery complete — merchant authorization needed to proceed', 'info');
        } else if (res.status === 'FALLBACK_READY') {
          kkToast(`Fallback ready (${res.connectionLevelLabel || 'Catalogue / Partner Portal'})`);
        } else {
          kkToast('Connection could not complete automatically', 'error');
        }
        await renderConnectHub(rootBody);
      } catch (e) {
        clearInterval(ticker);
        state.isConnecting = false;
        kkToast(e.message, 'error');
        renderAutonomousConnectTab(pane, rootBody);
      }
    };

    pane.querySelector('#rcStartAutoBtn').onclick = startAuto;
    pane.querySelector('#rcAutoUrlInput').onkeydown = (e) => {
      if (e.key === 'Enter') startAuto();
    };

    // Bind Auto-Generate Rasviyo Pairing Key & Secret button
    const genCredBtn = pane.querySelector('#rcGenPairingKitBtn');
    if (genCredBtn && run) {
      genCredBtn.onclick = async () => {
        genCredBtn.disabled = true;
        genCredBtn.textContent = 'Generating 256-bit Keys…';
        try {
          const kit = await adminApi(`/admin/connect/autonomous/runs/${run.id}/generate-credentials`, {
            method: 'POST',
            body: { websiteUrl: run.websiteUrl, merchantName: run.profile?.name?.value },
          });
          const keyEl = pane.querySelector('#rcResumeApiKey');
          const secEl = pane.querySelector('#rcResumeApiSecret');
          if (keyEl) {
            keyEl.type = 'text';
            keyEl.value = kit.apiKey;
          }
          if (secEl) {
            secEl.type = 'text';
            secEl.value = kit.apiSecret;
          }
          const kitBox = pane.querySelector('#rcGeneratedKitBox');
          if (kitBox) {
            kitBox.style.display = 'block';
            kitBox.innerHTML = `
              <div class="row" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
                <strong style="font-size:12.5px;color:#065f46">✅ Generated 256-bit Rasviyo Pairing Kit (Auto-Filled Above)</strong>
                <button type="button" class="btn sm secondary" id="rcCopyKitBtn">Copy .env Kit</button>
              </div>
              <pre class="ai-code-block" style="margin:0;font-size:11.5px">${esc(kit.envSnippet)}</pre>
              <div class="muted" style="font-size:11.5px;margin-top:6px">${esc(kit.note)}</div>
            `;
            kitBox.querySelector('#rcCopyKitBtn').onclick = () => {
              navigator.clipboard?.writeText(kit.envSnippet);
              kkToast('Copied Rasviyo SDK .env credentials');
            };
          }
          kkToast('Generated & auto-filled 256-bit Rasviyo API Key & Secret');
        } catch (e) {
          kkToast(e.message, 'error');
        } finally {
          genCredBtn.disabled = false;
          genCredBtn.textContent = '✨ Auto-Generate Key & Secret';
        }
      };
    }

    // Bind One-Click Partner Portal Enrollment button
    const enrollPortalBtn = pane.querySelector('#rcEnrollPartnerPortalBtn');
    if (enrollPortalBtn && run) {
      enrollPortalBtn.onclick = async () => {
        enrollPortalBtn.disabled = true;
        enrollPortalBtn.textContent = 'Enrolling…';
        try {
          const updated = await adminApi(`/admin/connect/autonomous/runs/${run.id}/enroll-partner-portal`, {
            method: 'POST',
            body: { websiteUrl: run.websiteUrl },
          });
          state.currentRun = updated;
          kkToast(`Enrolled ${updated.websiteSummary?.merchantName || 'restaurant'} in Rasviyo Partner Portal (LEVEL 1)`);
          await renderConnectHub(rootBody);
        } catch (e) {
          enrollPortalBtn.disabled = false;
          enrollPortalBtn.textContent = '🏠 Enroll via Partner Portal (No Key Needed)';
          kkToast(e.message, 'error');
        }
      };
    }

    // Bind resume authorization button if rendered
    const resumeBtn = pane.querySelector('#rcResumeAuthBtn');
    if (resumeBtn && run) {
      resumeBtn.onclick = async () => {
        const body = {};
        const keyEl = pane.querySelector('#rcResumeApiKey');
        const secEl = pane.querySelector('#rcResumeApiSecret');
        const tokEl = pane.querySelector('#rcResumeToken');
        const feedEl = pane.querySelector('#rcResumeFeedUrl');
        const consentEl = pane.querySelector('#rcResumeConsent');
        const fields = run.authorizationRequest?.fieldsNeeded || [];

        if (keyEl?.value?.trim()) {
          if (fields.includes('consumerKey')) body.consumerKey = keyEl.value.trim();
          else body.apiKey = keyEl.value.trim();
        }
        if (secEl?.value?.trim()) {
          if (fields.includes('consumerSecret')) body.consumerSecret = secEl.value.trim();
          else body.apiSecret = secEl.value.trim();
        }
        if (tokEl?.value?.trim()) {
          body.oauthAccessToken = tokEl.value.trim();
          body.bearerToken = tokEl.value.trim();
        }
        if (feedEl?.value?.trim()) body.feedUrl = feedEl.value.trim();
        if (consentEl?.checked) body.grantMerchantConsent = true;

        resumeBtn.disabled = true;
        resumeBtn.textContent = 'Resuming…';
        try {
          const updated = await adminApi(`/admin/connect/autonomous/runs/${run.id}/resume`, {
            method: 'POST',
            body: { ...body, websiteUrl: run.websiteUrl },
          });
          state.currentRun = updated;
          kkToast(`Resumed: ${updated.status} (LEVEL ${updated.connectionLevel ?? 0})`);
          await renderConnectHub(rootBody);
        } catch (e) {
          resumeBtn.disabled = false;
          resumeBtn.textContent = 'Authorize & Resume Automatic Connection →';
          kkToast(e.message, 'error');
        }
      };
    }

    // Bind publish / sync quick buttons on completed run
    const copyPartnerBtn = pane.querySelector('#rcCopyPartnerLoginBtn');
    if (copyPartnerBtn) {
      copyPartnerBtn.onclick = () => {
        navigator.clipboard?.writeText(copyPartnerBtn.dataset.login || '');
        kkToast('Restaurant Partner login copied');
      };
    }
    const quickPub = pane.querySelector('#rcRunPublishBtn');
    if (quickPub && run?.websiteId) {
      quickPub.onclick = async () => {
        try {
          const targetPub = quickPub.dataset.pub === '1';
          await adminApi(`/admin/connect/websites/${run.websiteId}/publish`, { method: 'POST', body: { published: targetPub } });
          kkToast(targetPub ? 'Restaurant published to Rasviyo Marketplace!' : 'Restaurant paused');
          await renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    }
  }

  function renderAutonomousRunResult(run) {
    const stages = run.stages || [];
    const pct = run.progressPercent != null ? run.progressPercent : stages.length ? Math.round((stages.filter((s) => s.status === 'DONE' || s.status === 'SKIPPED').length / stages.length) * 100) : 0;
    const prof = run.profile || {};
    const stats = run.menuStats || { restaurantsImported: 0, branchesImported: 0, categoriesImported: 0, itemsImported: 0, queuedForReview: 0 };
    const ord = run.orderingStatus || { verified: false, mode: 'BROWSE_OR_REFERRAL_ONLY', note: 'Not verified' };
    const lvlNum = Number(run.connectionLevel ?? 0);
    const lvlLabel = run.connectionLevelLabel || 'Website Detected';
    const authReq = run.authorizationRequest;
    const fieldsNeeded = authReq?.fieldsNeeded || [];
    const matchedWebsite = state.websites.find((w) => w.id === run.websiteId);
    const reviewFields = ['name', 'address', 'city', 'phone']
      .filter((k) => prof[k]?.needsReview)
      .map((k) => k);

    return `
      <div class="card rc-result-summary">
        <div class="rc-result-head">
          <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap">
            ${levelBadge(lvlNum, lvlLabel)}
            ${statusPill(run.status)}
            ${run.selectedStrategy ? `<span class="badge info">${esc(run.selectedStrategy.connectorType)}</span>` : ''}
            ${run.syncStrategy ? `<span class="badge neutral">Sync: ${esc(run.syncStrategy.label)}${run.syncStrategy.isRealTime ? ' (Real-time)' : ' (Scheduled)'}</span>` : ''}
          </div>
          <div class="row" style="gap:8px;align-items:center">
            <span class="muted" style="font-size:12px">Run <code>${esc(run.id)}</code> · ${pct}% complete</span>
            ${
              matchedWebsite
                ? `<button class="btn sm ${matchedWebsite.published ? 'secondary' : 'primary'}" id="rcRunPublishBtn" data-pub="${matchedWebsite.published ? '0' : '1'}">${matchedWebsite.published ? 'Pause Live Listing' : 'Publish to Marketplace'}</button>`
                : ''
            }
          </div>
        </div>

        <div class="rc-progress-track" style="margin:12px 0 14px">
          <div class="rc-progress-fill ${run.status === 'FAILED' ? 'err' : run.status === 'AUTHORIZATION_REQUIRED' ? 'warn' : ''}" style="width:${Math.max(8, pct)}%"></div>
        </div>

        <div class="rc-summary-4col">
          <div class="rc-sum-box">
            <div class="rc-sum-k">Detected Restaurant</div>
            <div class="rc-sum-v">${esc(prof.name?.value || run.websiteSummary?.merchantName || 'Not detected yet')}</div>
            <div class="rc-sum-s">
              ${prof.city?.value ? esc(prof.city.value) : esc(run.normalizedOrigin || run.websiteUrl)}
              ${prof.name?.confidence ? ` · ${Math.round(prof.name.confidence)}% confidence` : ''}
            </div>
            ${prof.cuisines?.length ? `<div class="chips" style="margin-top:6px">${prof.cuisines.slice(0, 3).map((c) => `<span class="badge neutral">${esc(c)}</span>`).join('')}</div>` : ''}
          </div>

          <div class="rc-sum-box">
            <div class="rc-sum-k">Imported Menu Stats</div>
            <div class="rc-sum-v">${stats.itemsImported} <span style="font-size:13px;font-weight:600;color:var(--muted)">items</span></div>
            <div class="rc-sum-s">${stats.restaurantsImported} restaurant · ${stats.branchesImported} branch · ${stats.categoriesImported} categories</div>
          </div>

          <div class="rc-sum-box">
            <div class="rc-sum-k">Ordering Capability</div>
            <div class="rc-sum-v" style="font-size:15px;color:${ord.verified ? '#059669' : '#b45309'}">
              ${ord.verified ? '✅ Verified Instant Ordering' : esc(String(ord.mode || '').replace(/_/g, ' '))}
            </div>
            <div class="rc-sum-s">${esc(ord.note || '')}</div>
          </div>

          <div class="rc-sum-box">
            <div class="rc-sum-k">Connection Level</div>
            <div class="rc-sum-v" style="font-size:15px">LEVEL ${lvlNum} / 7</div>
            <div class="rc-sum-s">${esc(lvlLabel)}</div>
          </div>
        </div>

        ${
          run.partnerPortalAccount
            ? `<div style="margin-top:12px;padding:12px 14px;border-radius:12px;background:#F0FDF4;border:1px solid #86EFAC;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                 <div>
                   <div style="font-size:12px;font-weight:800;color:#166534;letter-spacing:.03em">🔑 AUTO-CREATED RESTAURANT PARTNER LOGIN</div>
                   <div style="font-size:13px;color:#14532D;margin-top:4px">
                     Email: <code>${esc(run.partnerPortalAccount.email)}</code> &nbsp;·&nbsp;
                     Password: <code>${esc(run.partnerPortalAccount.password)}</code>
                   </div>
                   <div style="font-size:11.5px;color:#15803D;margin-top:2px">${esc(run.partnerPortalAccount.note)}</div>
                 </div>
                 <button type="button" class="btn secondary sm" id="rcCopyPartnerLoginBtn" data-login="Email: ${esc(run.partnerPortalAccount.email)} | Password: ${esc(run.partnerPortalAccount.password)}">Copy Login</button>
               </div>`
            : ''
        }

        ${
          reviewFields.length
            ? `<div class="rc-notice-bar warn" style="margin-top:12px">
                 <strong>Uncertain fields flagged for human review (never invented):</strong> ${esc(reviewFields.join(', '))}
               </div>`
            : ''
        }

        ${
          authReq?.required
            ? `
          <div class="rc-auth-prompt">
            <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
              <strong>🔐 ${esc(authReq.title || 'Merchant Authorization Needed')}</strong>
              <span class="badge warning">Priority Tier #${authReq.authPriorityTier || 1} · ${esc(authReq.authMethod)}</span>
            </div>
            <p style="margin:0 0 10px;font-size:13px;color:#334155">${esc(authReq.instructions || '')}</p>
            <div class="grid-2" style="gap:10px">
              ${
                fieldsNeeded.includes('merchantConsent')
                  ? `<label class="rc-adv-check" style="grid-column:1/-1;margin:0;padding:10px 12px;background:#fff;border:1px solid #fed7aa;border-radius:10px">
                       <input type="checkbox" id="rcResumeConsent" checked />
                       <span><strong>Confirm verified merchant marketplace enrollment consent</strong> for <code>${esc(run.normalizedOrigin || run.websiteUrl)}</code></span>
                     </label>`
                  : fieldsNeeded.includes('oauthAccessToken') || fieldsNeeded.includes('bearerToken')
                    ? `<div style="grid-column:1/-1">
                         <label class="field-lbl" for="rcResumeToken">Authorized OAuth / Bearer Token</label>
                         <input id="rcResumeToken" class="input" type="password" placeholder="Paste token after merchant authorization" />
                       </div>`
                    : fieldsNeeded.includes('feedUrl') && !fieldsNeeded.includes('apiKey')
                      ? `<div style="grid-column:1/-1">
                           <label class="field-lbl" for="rcResumeFeedUrl">Authorized Menu Feed URL (JSON / CSV / XML)</label>
                           <input id="rcResumeFeedUrl" class="input" placeholder="https://restaurant.com/menu-feed.json" />
                         </div>`
                      : `<div>
                           <label class="field-lbl" for="rcResumeApiKey">${fieldsNeeded.includes('consumerKey') ? 'Consumer Key (ck_...)' : 'API Key / Access Token'}</label>
                           <input id="rcResumeApiKey" class="input" type="password" placeholder="Enter merchant-authorized key" />
                         </div>
                         <div>
                           <label class="field-lbl" for="rcResumeApiSecret">${fieldsNeeded.includes('consumerSecret') ? 'Consumer Secret (cs_...)' : 'API Secret (if required)'}</label>
                           <input id="rcResumeApiSecret" class="input" type="password" placeholder="Optional unless required by provider" />
                         </div>`
              }
            </div>
            <div class="row" style="margin-top:12px;gap:8px;align-items:center;flex-wrap:wrap">
              <button class="btn primary sm" id="rcResumeAuthBtn">Authorize &amp; Resume Automatic Connection →</button>
              <button type="button" class="btn secondary sm" id="rcGenPairingKitBtn">✨ Auto-Generate Key &amp; Secret</button>
              ${
                authReq.canFallbackToPartnerPortal
                  ? `<button type="button" class="btn secondary sm" id="rcEnrollPartnerPortalBtn">🏠 Enroll via Partner Portal (No Key Needed)</button>`
                  : ''
              }
            </div>
            <div id="rcGeneratedKitBox" style="display:none;margin-top:10px;padding:12px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0"></div>
            <div class="muted" style="font-size:12px;margin-top:8px">AES-256-GCM encrypted vault · never exposed to mobile or AI</div>
          </div>
        `
            : ''
        }

        ${
          authReq?.canFallbackToPartnerPortal || authReq?.recommendedSdk
            ? `<div class="rc-notice-bar info" style="margin-top:12px">
                 <strong>Supported Fallbacks:</strong>
                 ${authReq.canFallbackToPartnerPortal ? 'Rasviyo Partner Portal available after merchant enrollment &amp; fulfillment agreement. ' : ''}
                 ${authReq.recommendedSdk ? `Recommended SDK: <code>${esc(authReq.recommendedSdk)}</code>` : ''}
               </div>`
            : ''
        }
      </div>

      <div class="grid-2" style="margin-top:14px;align-items:start">
        <div class="card card-pad">
          <h4 style="margin:0 0 10px">Live 12-Stage Execution Trace</h4>
          <div class="rc-stage-list">
            ${stages
              .map(
                (st, i) => `
              <div class="rc-stage-row ${st.status.toLowerCase()}">
                <div class="rc-stage-num">${st.status === 'DONE' ? '✓' : st.status === 'FAILED' ? '!' : st.status === 'ACTION_REQUIRED' ? '🔑' : i + 1}</div>
                <div style="flex:1;min-width:0">
                  <div class="row" style="justify-content:space-between;gap:8px">
                    <strong style="font-size:13px">${esc(st.label)}</strong>
                    <span class="muted" style="font-size:11px">${st.durationMs != null ? `${st.durationMs}ms` : st.status}</span>
                  </div>
                  <div class="muted" style="font-size:12px;margin-top:2px">${esc(st.detail || '')}</div>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="card card-pad">
          <h4 style="margin:0 0 10px">Strategy Ranking &amp; Decision History</h4>
          <p class="muted" style="font-size:12px;margin:0 0 10px">Evaluated across compatibility, existing authorization, catalogue completeness, live ordering, webhooks, reliability &amp; rate limits. Unauthorized connectors are never auto-selected.</p>
          ${
            (run.decisionHistory || []).length
              ? `<div class="table-wrap"><table class="table">
                   <thead><tr><th>Connector</th><th>Score</th><th>Auth</th><th>Decision</th></tr></thead>
                   <tbody>
                     ${run.decisionHistory
                       .slice(0, 6)
                       .map(
                         (d) => `
                       <tr>
                         <td><strong>${esc(d.connectorType)}</strong><br/><span class="muted" style="font-size:11px">${esc(d.integrationMode)}</span></td>
                         <td><span class="badge ${d.selected ? 'success' : 'neutral'}">${d.score}</span></td>
                         <td><span class="badge ${d.authorizedNow ? 'success' : 'warning'}">${d.authorizedNow ? 'Authorized' : 'Needs Auth'}</span></td>
                         <td style="font-size:11.5px">${d.selected ? '<strong>Selected</strong> — ' : ''}${esc(d.reason)}</td>
                       </tr>
                     `
                       )
                       .join('')}
                   </tbody>
                 </table></div>`
              : '<p class="muted" style="font-size:12px">No strategy candidates recorded for this URL.</p>'
          }
        </div>
      </div>
    `;
  }

  /* ==================== TAB 2: CONNECTED RESTAURANTS ==================== */
  function renderConnectedRestaurantsTab(pane, rootBody) {
    const runs = state.autonomousOverview?.recentRuns || [];
    const filtered = state.websites.filter((w) => {
      if (state.filterMode && (w.integrationMode || w.connectionMode) !== state.filterMode) return false;
      if (state.filterSearch) {
        const q = state.filterSearch.toLowerCase();
        if (!`${w.merchantName} ${w.websiteUrl} ${w.providerName || ''}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    pane.innerHTML = `
      <div class="card card-pad">
        <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap">
          <h3 style="margin:0">Connected Restaurants (${filtered.length})</h3>
          <div class="row" style="gap:8px">
            <input id="rcFilterSearch" class="input" style="width:220px" placeholder="Search restaurant or URL..." value="${esc(state.filterSearch)}" />
            <select id="rcFilterMode" class="input" style="width:180px">
              ${V4_MODES.map((m) => `<option value="${m.id}" ${m.id === state.filterMode ? 'selected' : ''}>${esc(m.id || 'All Modes')}</option>`).join('')}
            </select>
          </div>
        </div>
        ${
          filtered.length === 0
            ? '<p class="muted">No restaurants connected yet. Enter a website URL in the <strong>AI Connect</strong> tab to connect automatically.</p>'
            : `<div class="table-wrap"><table class="table">
                 <thead><tr><th>Restaurant</th><th>Level</th><th>Mode &amp; Status</th><th>Menu Imported</th><th>Actions</th></tr></thead>
                 <tbody>
                   ${filtered
                     .map((w) => {
                       const lv = inferWebsiteLevel(w, runs);
                       return `
                       <tr>
                         <td><strong>${esc(w.merchantName)}</strong><br/><span class="muted" style="font-size:11px">${esc(w.websiteUrl)}</span></td>
                         <td>${levelBadge(lv.level)}</td>
                         <td><span class="badge info">${esc(w.integrationMode || w.connectionMode)}</span> ${statusPill(w.v4Status || w.lifecycleState)}</td>
                         <td style="font-size:12px">${w.syncedRestaurantsCount}R · ${w.syncedItemsCount} items</td>
                         <td>
                           <div class="row" style="gap:6px;flex-wrap:wrap">
                             <button class="btn sm secondary" data-act="sync" data-id="${esc(w.id)}">Sync</button>
                             <button class="btn sm secondary" data-act="test" data-id="${esc(w.id)}">Test</button>
                             <button class="btn sm ${w.published ? 'secondary' : 'primary'}" data-act="pub" data-pub="${w.published ? '0' : '1'}" data-id="${esc(w.id)}">${w.published ? 'Pause' : 'Go Live'}</button>
                             <button class="btn sm danger" data-act="del" data-name="${esc(w.merchantName)}" data-id="${esc(w.id)}">Remove</button>
                           </div>
                         </td>
                       </tr>`;
                     })
                     .join('')}
                 </tbody>
               </table></div>`
        }
      </div>
    `;

    pane.querySelector('#rcFilterSearch').oninput = (e) => {
      state.filterSearch = e.target.value;
      renderConnectedRestaurantsTab(pane, rootBody);
    };
    pane.querySelector('#rcFilterMode').onchange = (e) => {
      state.filterMode = e.target.value;
      renderConnectedRestaurantsTab(pane, rootBody);
    };
    pane.querySelectorAll('[data-act]').forEach((btn) => {
      btn.onclick = async () => {
        const { id, act, name } = btn.dataset;
        if (act === 'del' && !window.confirm(`Disconnect "${name}" from Rasviyo AI Connect? Existing order history is preserved.`)) {
          return;
        }
        try {
          if (act === 'sync') {
            const r = await adminApi(`/admin/connect/websites/${id}/sync`, { method: 'POST' });
            kkToast(`Synced ${r.itemsSynced} menu items`);
          } else if (act === 'test') {
            const r = await adminApi(`/admin/connect/websites/${id}/test`, { method: 'POST' });
            kkToast(r.passed ? 'Connection test passed' : `Test warning: ${r.resolutionAction}`);
          } else if (act === 'pub') {
            await adminApi(`/admin/connect/websites/${id}/publish`, { method: 'POST', body: { published: btn.dataset.pub === '1' } });
            kkToast(btn.dataset.pub === '1' ? 'Now Live on Rasviyo Marketplace!' : 'Paused');
          } else if (act === 'del') {
            await adminApi(`/admin/connect/websites/${id}`, { method: 'DELETE' });
            kkToast('Restaurant disconnected');
          }
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    });
  }

  /* ==================== TAB 3: CONNECTOR REGISTRY ==================== */
  function renderConnectorRegistryTab(pane, rootBody) {
    const connectors = state.enterpriseConnectors || [];
    const providers = state.providers || [];
    const reused = state.autonomousOverview?.strategyHistory || [];

    pane.innerHTML = `
      ${
        reused.length
          ? `<div class="card card-pad" style="margin-bottom:14px">
               <h4 style="margin:0 0 8px">Validated Reusable Platform Configurations (${reused.length})</h4>
               <p class="muted" style="font-size:12px;margin:0 0 10px">When another restaurant uses the same software, Rasviyo automatically recommends these validated connectors while enforcing independent merchant authorization.</p>
               <div class="table-wrap"><table class="table">
                 <thead><tr><th>Platform Fingerprint</th><th>Connector</th><th>Success Rate</th><th>Verified Uses</th></tr></thead>
                 <tbody>${reused.map((r) => `<tr><td><code>${esc(r.technologyFingerprint)}</code></td><td><strong>${esc(r.connectorType)}</strong></td><td><span class="badge success">${Math.round(((r.successfulRuns || 0) / Math.max(1, r.totalRuns || 1)) * 100)}%</span></td><td>${r.totalRuns || 1}</td></tr>`).join('')}</tbody>
               </table></div>
             </div>`
          : ''
      }
      <div class="card card-pad">
        <h3 style="margin:0 0 4px">Dynamic Connector Registry (${connectors.length || providers.length})</h3>
        <p class="muted" style="font-size:12.5px;margin:0 0 14px">Reusable adapters with version lifecycle, capability flags, auth requirements, and rate limits.</p>
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(275px,1fr));gap:12px">
          ${(connectors.length ? connectors : providers)
            .map((c) => {
              const name = c.displayName || c.providerName || c.connectorType;
              const ver = c.version ? `v${c.version}` : c.recommendedMode || '';
              const caps = c.supportedCapabilities || [];
              return `
              <div class="card card-pad" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;border:1px solid #f1ece4">
                <div>
                  <div class="row" style="justify-content:space-between;align-items:center;gap:6px">
                    <strong style="font-size:14px">${esc(name)}</strong>
                    <span class="badge info">${esc(ver)}</span>
                  </div>
                  <div class="muted" style="font-size:12px;margin-top:4px">${esc(c.description || (c.supportedDomains || []).slice(0, 2).join(', ') || 'Universal restaurant adapter')}</div>
                  <div class="chips" style="margin-top:8px">
                    ${c.lifecycleStatus ? `<span class="badge success">${esc(c.lifecycleStatus)}</span>` : ''}
                    ${caps.slice(0, 3).map((cap) => `<span class="badge neutral">${esc(cap)}</span>`).join('')}
                    ${!caps.length && c.orderSubmissionCapability ? '<span class="badge success">Orders</span>' : ''}
                    ${!caps.length && c.catalogAccessCapability ? '<span class="badge success">Menu</span>' : ''}
                  </div>
                </div>
                <button class="btn secondary sm" style="width:100%" data-try-conn="${esc(c.connectorType || c.id)}">Use with URL →</button>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    `;

    pane.querySelectorAll('[data-try-conn]').forEach((btn) => {
      btn.onclick = () => {
        state.activeTab = 'ai-connect';
        renderConnectHub(rootBody);
      };
    });
  }

  /* ==================== TAB 4: AI ASSISTANT ==================== */
  function renderAiDocVisualCard(res) {
    if (!res) return '';
    const score = Number(res.readinessScore ?? 0);
    const scoreColor = score >= 75 ? '#10b981' : score >= 40 ? '#f59e0b' : '#ef4444';
    const eps = Object.entries(res.recommendedEndpoints || {}).filter(([, v]) => Boolean(v));
    const detected = res.detectedCapabilities || [];
    const missing = res.missingCapabilities || [];
    const steps = res.recommendedNextSteps || [];

    return `
      <div class="ai-report-card">
        <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <div style="font-size:12px;font-weight:700;color:var(--muted)">INTEGRATION READINESS</div>
            <div style="font-size:24px;font-weight:800;color:${scoreColor}">${score}% Ready</div>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap">
            <span class="badge info">Auth: ${esc(res.inferredAuthMethod || 'Check Docs')}</span>
            <span class="badge ${res.directOrderingReady ? 'success' : 'warning'}">${res.directOrderingReady ? 'Orders Ready' : 'Browse-Only'}</span>
          </div>
        </div>
        <div class="ai-score-track"><div class="ai-score-fill" style="width:${Math.min(100, Math.max(4, score))}%;background:${scoreColor}"></div></div>
        ${res.aiSummary ? `<div class="ai-summary-box">${esc(res.aiSummary)}</div>` : ''}
        ${
          eps.length
            ? `<div style="margin-top:12px"><div class="ai-sec-title">Detected API Endpoints</div><div class="ai-ep-grid">${eps.map(([k, v]) => `<div class="ai-ep-row"><span class="ai-ep-key">${esc(k)}</span><code>${esc(v)}</code></div>`).join('')}</div></div>`
            : ''
        }
        <div class="grid-2" style="gap:10px;margin-top:12px">
          <div class="ai-mini-box ok">
            <div class="ai-sec-title">✅ What Works (${detected.length})</div>
            ${detected.length ? detected.map((c) => `<div class="ai-list-item">• ${esc(c.replace(/_/g, ' '))}</div>`).join('') : '<div class="muted" style="font-size:12px">None yet</div>'}
          </div>
          <div class="ai-mini-box warn">
            <div class="ai-sec-title">⚠️ Missing for Live Orders (${missing.length})</div>
            ${missing.map((m) => `<div class="ai-list-item"><strong>${esc((m.capability || m).toString().replace(/_/g, ' '))}</strong>${m.remediation ? `<div class="muted" style="font-size:11px">${esc(m.remediation)}</div>` : ''}</div>`).join('') || '<div class="muted" style="font-size:12px">None — fully ready!</div>'}
          </div>
        </div>
        ${steps.length ? `<div style="margin-top:10px"><div class="ai-sec-title">Recommended Next Steps</div><ol class="ai-step-list">${steps.map((st) => `<li>${esc(st)}</li>`).join('')}</ol></div>` : ''}
      </div>
    `;
  }

  function renderAiStudio(pane) {
    const cfg = state.aiConfig || { llmEnabled: false, provider: 'RULE_BASED_COPILOT', model: 'deterministic-v4' };
    const docRes = state.aiDocResult;
    const adpRes = state.aiAdapterResult;
    const tstRes = state.aiTestResult;
    const valRes = state.aiValResult;
    const mapRes = state.aiMapResult;
    const errRes = state.aiErrResult;

    pane.innerHTML = `
      <div class="card card-pad" style="margin-bottom:14px">
        <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <h3 style="margin:0">AI Integration Assistant</h3>
            <p class="muted" style="margin:3px 0 0;font-size:13px">Schema-constrained OpenAPI &amp; JSON analysis, sandboxed adapter &amp; test generation, and error diagnostics.</p>
          </div>
          <span class="badge ${cfg.llmEnabled ? 'success' : 'info'}">${cfg.llmEnabled ? `Live AI · ${esc(cfg.model)}` : 'Built-in Schema Copilot'}</span>
        </div>
      </div>

      <div class="grid-2" style="gap:14px;align-items:start">
        <div class="card card-pad">
          <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">
            <h4 style="margin:0">1. Analyze Authorized API Docs &amp; Generate Adapter</h4>
            <button class="btn primary sm" id="aiAutoDetectBtn">✨ Auto-Detect from URL</button>
          </div>
          <div class="grid-2" style="gap:8px">
            <div><label class="field-lbl">Website URL</label><input id="aiUrl" class="input" value="${esc(state.aiAutoDetected?.websiteUrl || state.websiteUrl || '')}" placeholder="https://your-restaurant.com" /></div>
            <div><label class="field-lbl">Restaurant Name (Auto-detected)</label><input id="aiMerchant" class="input" value="${esc(state.aiAutoDetected?.merchantName || state.currentRun?.profile?.name?.value || '')}" placeholder="Auto-detected from website" /></div>
          </div>
          <label class="field-lbl" style="margin-top:8px">Detected API Endpoints / Menu Sources</label>
          <textarea id="aiDocsInput" class="input" rows="3" style="font-family:monospace;font-size:12px" placeholder="Click 'Auto-Detect from URL' to discover real endpoints &amp; menu pages">${esc(state.aiAutoDetected?.endpointsText || '')}</textarea>
          ${state.aiAutoDetected?.note ? `<div class="muted" style="font-size:12px;margin-top:6px">✨ ${esc(state.aiAutoDetected.note)}</div>` : ''}
          <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn primary sm" id="aiAnalyzeBtn">Analyze Readiness</button>
            <button class="btn secondary sm" id="aiGenAdapterBtn">Generate Sandboxed Adapter</button>
            <button class="btn secondary sm" id="aiGenTestsBtn">Generate Tests</button>
          </div>
          ${renderAiDocVisualCard(docRes)}
          ${
            adpRes
              ? `<div class="ai-report-card">
                   <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px">
                     <strong>Generated Adapter (${esc(adpRes.filename || 'adapter.ts')}) — Requires Approval</strong>
                     <button class="btn sm secondary" id="aiCopyCodeBtn">Copy Code</button>
                   </div>
                   <pre class="ai-code-block">${esc(adpRes.code || '')}</pre>
                 </div>`
              : ''
          }
          ${
            tstRes
              ? `<div class="ai-report-card">
                   <div class="ai-sec-title">Generated Sandbox Tests (${(tstRes.testCases || []).length})</div>
                   ${(tstRes.testCases || []).map((tc) => `<div class="ai-ep-row" style="margin-bottom:6px"><span class="badge info">${esc(tc.method)}</span><div style="flex:1"><div style="font-size:12px;font-weight:600">${esc(tc.name)}</div><code style="font-size:11px">${esc(tc.endpoint)}</code></div></div>`).join('')}
                 </div>`
              : ''
          }
        </div>

        <div class="card card-pad">
          <h4 style="margin:0 0 10px">2. Map Menu JSON &amp; Diagnose Errors</h4>
          <label class="field-lbl">Live Detected Menu JSON</label>
          <textarea id="aiSampleJson" class="input" rows="4" style="font-family:monospace;font-size:12px" placeholder="Click 'Auto-Detect from URL' to load live menu items from the restaurant website">${esc(state.aiAutoDetected?.sampleMenuJson?.length ? JSON.stringify(state.aiAutoDetected.sampleMenuJson, null, 2) : '')}</textarea>
          <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn primary sm" id="aiValidateBtn">Validate JSON</button>
            <button class="btn secondary sm" id="aiMapBtn">Auto-Map Fields</button>
          </div>
          ${
            valRes
              ? `<div class="ai-report-card">
                   <div class="row" style="justify-content:space-between;align-items:center"><strong>${valRes.valid ? '✅ Valid Menu Schema' : '❌ Schema Needs Fixes'}</strong><span class="muted" style="font-size:12px">${valRes.itemsInspected} items</span></div>
                   ${(valRes.issues || []).map((i) => `<div class="ai-list-item"><span class="badge ${i.severity === 'ERROR' ? 'danger' : 'warning'}">${esc(i.severity)}</span> <code>${esc(i.field)}</code> — ${esc(i.message)}</div>`).join('')}
                 </div>`
              : ''
          }
          ${
            mapRes
              ? `<div class="ai-report-card">
                   <div class="ai-sec-title">Canonical Field Mappings</div>
                   <div class="table-wrap"><table class="table"><thead><tr><th>Source</th><th>→ Rasviyo</th><th>Confidence</th></tr></thead><tbody>${(mapRes.mappings || []).map((m) => `<tr><td><code>${esc(m.sourceField)}</code></td><td><code>${esc(m.targetField)}</code></td><td><span class="badge success">${Math.round((m.confidence || 0.9) * 100)}%</span></td></tr>`).join('')}</tbody></table></div>
                 </div>`
              : ''
          }
          <hr style="margin:14px 0;border:none;border-top:1px solid var(--line)" />
          <label class="field-lbl">Explain an Integration Error</label>
          <div class="row" style="gap:8px">
            <input id="aiErrMsg" class="input" placeholder="e.g. HTTP 429 Rate Limit or 403 CloudFront WAF" />
            <button class="btn secondary sm" id="aiDiagBtn">Explain</button>
          </div>
          ${
            errRes
              ? `<div class="ai-report-card">
                   <div class="row" style="justify-content:space-between"><strong>${esc(errRes.category || 'Diagnosis')}</strong><span class="badge warning">${esc(errRes.severity || 'INFO')}</span></div>
                   <p style="font-size:13px;margin:6px 0">${esc(errRes.rootCause)}</p>
                   <ol class="ai-step-list">${(errRes.recommendedActions || []).map((a) => `<li>${esc(a)}</li>`).join('')}</ol>
                 </div>`
              : ''
          }
        </div>
      </div>
    `;

    const copyBtn = pane.querySelector('#aiCopyCodeBtn');
    if (copyBtn && adpRes?.code) {
      copyBtn.onclick = () => {
        navigator.clipboard?.writeText(adpRes.code);
        kkToast('Adapter code copied');
      };
    }
    const autoDetectBtn = pane.querySelector('#aiAutoDetectBtn');
    if (autoDetectBtn) {
      autoDetectBtn.onclick = async () => {
        const websiteUrl = pane.querySelector('#aiUrl').value.trim();
        if (!websiteUrl) return kkToast('Enter a restaurant website URL first', 'error');
        autoDetectBtn.disabled = true;
        autoDetectBtn.textContent = 'Detecting...';
        try {
          state.aiAutoDetected = await adminApi('/admin/connect/ai/auto-detect', {
            method: 'POST',
            body: { websiteUrl },
          });
          state.websiteUrl = websiteUrl;
          kkToast(`Detected ${state.aiAutoDetected.totalItemsFound || 0} menu items from ${state.aiAutoDetected.merchantName}`);
          renderAiStudio(pane);
        } catch (e) {
          kkToast(e.message, 'error');
          autoDetectBtn.disabled = false;
          autoDetectBtn.textContent = '✨ Auto-Detect from URL';
        }
      };
    }
    pane.querySelector('#aiAnalyzeBtn').onclick = async () => {
      const websiteUrl = pane.querySelector('#aiUrl').value.trim();
      const merchantName = pane.querySelector('#aiMerchant').value.trim();
      const raw = pane.querySelector('#aiDocsInput').value.trim();
      const sampleEndpoints = raw ? raw.split('\n').map((s) => s.trim()).filter(Boolean) : ['/api/menu'];
      try {
        state.aiDocResult = await adminApi('/admin/connect/ai/analyze-docs', { method: 'POST', body: { websiteUrl, merchantName, sampleEndpoints } });
        renderAiStudio(pane);
      } catch (e) { kkToast(e.message, 'error'); }
    };
    pane.querySelector('#aiGenAdapterBtn').onclick = async () => {
      try {
        state.aiAdapterResult = await adminApi('/admin/connect/ai/generate-adapter', {
          method: 'POST',
          body: { websiteUrl: pane.querySelector('#aiUrl').value.trim(), merchantName: pane.querySelector('#aiMerchant').value.trim(), targetRuntime: 'node-express' },
        });
        renderAiStudio(pane);
      } catch (e) { kkToast(e.message, 'error'); }
    };
    pane.querySelector('#aiGenTestsBtn').onclick = async () => {
      try {
        state.aiTestResult = await adminApi('/admin/connect/ai/generate-tests', {
          method: 'POST',
          body: { websiteUrl: pane.querySelector('#aiUrl').value.trim(), merchantName: pane.querySelector('#aiMerchant').value.trim(), integrationMode: 'REST_API' },
        });
        renderAiStudio(pane);
      } catch (e) { kkToast(e.message, 'error'); }
    };
    pane.querySelector('#aiMapBtn').onclick = async () => {
      try {
        const parsed = JSON.parse(pane.querySelector('#aiSampleJson').value);
        state.aiMapResult = await adminApi('/admin/connect/ai/suggest-mappings', { method: 'POST', body: { entityType: 'MENU_ITEM', samplePayload: Array.isArray(parsed) ? parsed[0] || {} : parsed } });
        renderAiStudio(pane);
      } catch (e) { kkToast(e.message, 'error'); }
    };
    pane.querySelector('#aiValidateBtn').onclick = async () => {
      try {
        state.aiValResult = await adminApi('/admin/connect/ai/validate-response', { method: 'POST', body: { payload: JSON.parse(pane.querySelector('#aiSampleJson').value) } });
        renderAiStudio(pane);
      } catch (e) { kkToast(e.message, 'error'); }
    };
    pane.querySelector('#aiDiagBtn').onclick = async () => {
      const message = pane.querySelector('#aiErrMsg').value.trim();
      if (!message) return;
      try {
        state.aiErrResult = await adminApi('/admin/connect/ai/diagnose-error', { method: 'POST', body: { message } });
        renderAiStudio(pane);
      } catch (e) { kkToast(e.message, 'error'); }
    };
  }

  /* ==================== TAB 5: SYNCHRONIZATION ==================== */
  function renderSynchronizationTab(pane, rootBody) {
    const sync = state.syncOps || { checkpoints: [], deadLetters: [], locks: [] };
    const webhooks = state.operations?.webhooks || [];

    pane.innerHTML = `
      <div class="grid-2" style="gap:14px;align-items:start">
        <div class="card card-pad">
          <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px">
            <h4 style="margin:0">Active Sync Checkpoints (${(sync.checkpoints || []).length})</h4>
            <span class="badge info">8-Tier Auto Strategy</span>
          </div>
          <p class="muted" style="font-size:12px;margin:0 0 10px">Scheduled catalogue imports are clearly labeled as scheduled polling — never falsely described as real-time.</p>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Integration</th><th>Sync Type</th><th>Records</th><th>Status</th></tr></thead>
            <tbody>
              ${(sync.checkpoints || []).map((c) => `<tr><td><code>${esc(c.integrationId)}</code></td><td>${esc(c.syncType)}</td><td>${c.recordsSynced}</td><td>${statusPill(c.status)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No sync checkpoints yet.</td></tr>'}
            </tbody>
          </table></div>
        </div>

        <div class="card card-pad">
          <h4 style="margin:0 0 10px">Dead-Letter Queue (${(sync.deadLetters || []).length}) &amp; Webhooks (${webhooks.length})</h4>
          <div class="table-wrap" style="margin-bottom:14px"><table class="table">
            <thead><tr><th>Integration</th><th>Reason</th><th>Action</th></tr></thead>
            <tbody>
              ${(sync.deadLetters || []).map((d) => `<tr><td><code>${esc(d.integrationId)}</code></td><td style="font-size:12px">${esc(d.reason)}</td><td><button class="btn sm secondary" data-replay-dlq="${esc(d.id)}">Replay</button></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Zero dead-letter sync jobs.</td></tr>'}
            </tbody>
          </table></div>

          <div class="table-wrap"><table class="table">
            <thead><tr><th>Restaurant</th><th>Signed Webhook Endpoint</th><th>State</th></tr></thead>
            <tbody>
              ${webhooks.map((wh) => `<tr><td>${esc(wh.merchantName)}</td><td><code style="font-size:11px">${esc(wh.webhookUrl)}</code></td><td><span class="badge ${wh.active ? 'success' : 'warning'}">${wh.active ? 'Active' : 'Off'}</span></td></tr>`).join('') || '<tr><td colspan="3" class="muted">No webhook subscriptions yet.</td></tr>'}
            </tbody>
          </table></div>
        </div>
      </div>
    `;

    pane.querySelectorAll('[data-replay-dlq]').forEach((b) => {
      b.onclick = async () => {
        try {
          await adminApi(`/admin/connect/sync/dead-letters/${b.dataset.replayDlq}/replay`, { method: 'POST' });
          kkToast('Dead-letter job replayed');
          renderConnectHub(rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });
  }

  /* ==================== TAB 6: UNIVERSAL ORDER SYNC ==================== */
  async function renderOrderRoutingTab(pane, rootBody) {
    pane.innerHTML = '<div class="card card-pad"><p class="muted">Loading Universal Two-Way Order Synchronization telemetry...</p></div>';
    let overview;
    try {
      overview = await adminApi('/admin/connect/order-sync/overview');
    } catch (e) {
      pane.innerHTML = `<div class="card card-pad"><p class="muted">Could not load Order Sync overview: ${esc(e.message)}</p></div>`;
      return;
    }

    const k = overview.kpis || {};
    const websites = overview.websites || [];
    const mappings = overview.recentOrders || [];
    const outbox = overview.failedJobs || [];
    const dlq = overview.deadLetters || [];
    const recentEvents = overview.recentEvents || [];

    pane.innerHTML = `
      <div class="kpi-grid" style="margin-bottom:14px">
        <div class="kpi"><div class="kpi-label">Total Orders Synced</div><div class="kpi-val">${k.totalOrdersSynchronized ?? 0}</div><div class="kpi-sub">All connected restaurants</div></div>
        <div class="kpi"><div class="kpi-label">Successful Syncs</div><div class="kpi-val">${k.successfulCount ?? 0}</div><div class="kpi-sub">Acknowledged: ${k.acknowledgedCount ?? 0}</div></div>
        <div class="kpi"><div class="kpi-label">Pending Sync</div><div class="kpi-val">${k.pendingCount ?? 0}</div><div class="kpi-sub">Transactional outbox queue</div></div>
        <div class="kpi"><div class="kpi-label">Failed / DLQ</div><div class="kpi-val">${k.failedCount ?? 0}</div><div class="kpi-sub">DLQ items: ${k.deadLetterCount ?? dlq.length}</div></div>
        <div class="kpi"><div class="kpi-label">Avg Sync Latency</div><div class="kpi-val">${k.avgSyncLatencyMs ?? 0} ms</div><div class="kpi-sub">Last success: ${k.lastSuccessfulSyncAt ? new Date(k.lastSuccessfulSyncAt).toLocaleTimeString() : '—'}</div></div>
      </div>

      <div class="card card-pad" style="margin-bottom:14px">
        <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div>
            <h3 style="margin:0">Connected Website Order Sync Controls (${websites.length})</h3>
            <p class="muted" style="margin:2px 0 0;font-size:12.5px">Toggle order dispatch, bidirectional status webhooks, retry policies, and run live connection tests or order reconciliation per restaurant.</p>
          </div>
          <button class="btn secondary sm" id="rcRefreshOrderSyncBtn">↻ Refresh Telemetry</button>
        </div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Restaurant</th><th>Capabilities &amp; Health</th><th>Order Sync</th><th>2-Way Status</th><th>Retry Policy</th><th>Actions</th></tr></thead>
          <tbody>
            ${
              websites
                .map((w) => {
                  const s = w.settings || {};
                  const cbState = s.circuitState || 'CLOSED';
                  return `<tr>
                    <td><strong>${esc(w.merchantName)}</strong><br/><span class="muted" style="font-size:11px">${esc(w.websiteUrl)} · ${esc(w.integrationMode)}</span></td>
                    <td>
                      <span class="badge ${w.orderingSupported ? 'success' : 'warning'}">${w.orderingSupported ? 'Order API Ready' : 'Menu / Read-Only'}</span>
                      <span class="badge ${cbState === 'OPEN' ? 'danger' : 'info'}">CB: ${esc(cbState)}</span>
                      <div class="muted" style="font-size:11px;margin-top:3px">Health ${w.healthScore ?? 100}% · Synced ${w.ordersSynced ?? 0}/${w.ordersTotal ?? 0}</div>
                    </td>
                    <td><input type="checkbox" class="rc-os-toggle" data-wid="${esc(w.websiteId)}" data-field="orderSyncEnabled" ${s.orderSyncEnabled ? 'checked' : ''} /></td>
                    <td><input type="checkbox" class="rc-os-toggle" data-wid="${esc(w.websiteId)}" data-field="bidirectionalStatusSync" ${s.bidirectionalStatusSync ? 'checked' : ''} /></td>
                    <td style="font-size:11.5px">Max ${s.maxRetries ?? 5} retries<br/>Timeout ${s.requestTimeoutMs ?? 8000}ms<br/>Backoff ${s.baseBackoffMs ?? 1500}ms</td>
                    <td>
                      <div class="row" style="gap:6px;flex-wrap:wrap">
                        <button class="btn sm secondary rc-os-test" data-wid="${esc(w.websiteId)}">Test</button>
                        <button class="btn sm secondary rc-os-reconcile" data-wid="${esc(w.websiteId)}">Reconcile</button>
                        <button class="btn sm secondary rc-os-config" data-wid="${esc(w.websiteId)}" data-max="${s.maxRetries ?? 5}" data-timeout="${s.requestTimeoutMs ?? 8000}" data-backoff="${s.baseBackoffMs ?? 1500}" data-wh="${esc(s.webhookCallbackUrl || '')}">Configure</button>
                      </div>
                    </td>
                  </tr>`;
                })
                .join('') || '<tr><td colspan="6" class="muted">No connected websites yet. Connect a restaurant website in the AI Connect tab.</td></tr>'
            }
          </tbody>
        </table></div>
        <div id="rcOsConfigBox" style="margin-top:12px"></div>
      </div>

      <div class="card card-pad" style="margin-bottom:14px">
        <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div>
            <h3 style="margin:0">Synchronized Orders (${mappings.length})</h3>
            <p class="muted" style="margin:2px 0 0;font-size:12.5px">Click <strong>Timeline</strong> on any order to inspect outbound attempts, webhooks, correlation IDs, and status transitions.</p>
          </div>
          <span class="badge success">Idempotency &amp; Loop Guard Active</span>
        </div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Rasviyo Order</th><th>External Order ID</th><th>Source</th><th>Fulfillment</th><th>Payment / Refund</th><th>Sync Status</th><th>Timeline</th></tr></thead>
          <tbody>
            ${
              mappings
                .map(
                  (m) => `<tr>
                    <td><strong>${esc(m.rasviyoPublicRef || m.rasviyoOrderId)}</strong><br/><span class="muted" style="font-size:11px">${esc(m.websiteId)}</span></td>
                    <td><code>${esc(m.externalOrderId || 'PENDING_ACK')}</code></td>
                    <td><span class="badge info">${esc(m.orderSource)}</span></td>
                    <td><span class="badge warning">${esc(m.fulfillmentStatus)}</span></td>
                    <td style="font-size:11.5px">${esc(m.paymentStatus)} / ${esc(m.refundStatus)}</td>
                    <td><span class="badge ${m.syncStatus === 'SYNCED' ? 'success' : m.syncStatus === 'DEAD_LETTER' || m.syncStatus === 'FAILED' ? 'danger' : 'warning'}">${esc(m.syncStatus)}</span></td>
                    <td><button class="btn sm secondary rc-os-timeline" data-oid="${esc(m.rasviyoOrderId)}">Timeline</button></td>
                  </tr>`,
                )
                .join('') || '<tr><td colspan="7" class="muted">No orders synchronized yet. Place an order from Discover or the Mobile App to test live routing.</td></tr>'
            }
          </tbody>
        </table></div>
        <div id="rcOsTimelineBox" style="margin-top:12px"></div>
      </div>

      <div class="grid-2" style="gap:14px;align-items:start">
        <div class="card card-pad">
          <h4 style="margin:0 0 8px">Outbox &amp; Failed Sync Jobs (${outbox.length} queued · ${dlq.length} DLQ)</h4>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Order</th><th>State</th><th>Attempts</th><th>Last Error</th><th>Action</th></tr></thead>
            <tbody>
              ${
                outbox
                  .slice(0, 12)
                  .map(
                    (j) => `<tr>
                      <td><strong>${esc(j.rasviyoOrderId)}</strong><br/><span class="muted" style="font-size:11px">${esc(j.correlationId)}</span></td>
                      <td><span class="badge ${j.status === 'COMPLETED' ? 'success' : j.status === 'DEAD_LETTER' ? 'danger' : 'warning'}">${esc(j.status)}</span></td>
                      <td>${j.attempts}/${j.maxRetries}</td>
                      <td style="font-size:11.5px">${esc(j.lastError || '—')}</td>
                      <td>${j.status !== 'COMPLETED' ? `<button class="btn sm primary rc-os-retry" data-jid="${esc(j.id)}">Retry</button>` : '<span class="muted">Done</span>'}</td>
                    </tr>`,
                  )
                  .join('') || '<tr><td colspan="5" class="muted">No outbox jobs yet.</td></tr>'
              }
            </tbody>
          </table></div>
        </div>

        <div class="card card-pad">
          <h4 style="margin:0 0 8px">Recent Synchronization Events (${recentEvents.length})</h4>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Order</th><th>Transition</th><th>Origin</th><th>Time</th></tr></thead>
            <tbody>
              ${
                recentEvents
                  .slice(0, 12)
                  .map(
                    (ev) => `<tr>
                      <td><code>${esc(ev.rasviyoOrderId)}</code></td>
                      <td><strong>${esc(ev.fromStatus || 'NEW')} → ${esc(ev.toStatus)}</strong><br/><span class="muted" style="font-size:11px">${esc(ev.note || '')}</span></td>
                      <td><span class="badge info">${esc(ev.origin)}</span></td>
                      <td style="font-size:11px">${new Date(ev.occurredAt || ev.createdAt).toLocaleTimeString()}</td>
                    </tr>`,
                  )
                  .join('') || '<tr><td colspan="4" class="muted">No synchronization events logged yet.</td></tr>'
              }
            </tbody>
          </table></div>
        </div>
      </div>
    `;

    const refreshBtn = pane.querySelector('#rcRefreshOrderSyncBtn');
    if (refreshBtn) refreshBtn.onclick = () => renderOrderRoutingTab(pane, rootBody);

    pane.querySelectorAll('.rc-os-toggle').forEach((chk) => {
      chk.onchange = async () => {
        try {
          await adminApi(`/admin/connect/order-sync/websites/${chk.dataset.wid}/settings`, {
            method: 'PUT',
            body: { [chk.dataset.field]: chk.checked },
          });
          kkToast('Order sync setting updated');
        } catch (e) {
          kkToast(e.message, 'error');
          renderOrderRoutingTab(pane, rootBody);
        }
      };
    });

    pane.querySelectorAll('.rc-os-test').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const res = await adminApi(`/admin/connect/order-sync/websites/${btn.dataset.wid}/test`, { method: 'POST', body: {} });
          kkToast(`Connection test: ${res.health?.healthy ? 'Healthy' : 'Unreachable'} (${res.health?.latencyMs ?? 0}ms) · Mode: ${res.capabilities?.mode}`);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });

    pane.querySelectorAll('.rc-os-reconcile').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const res = await adminApi(`/admin/connect/order-sync/websites/${btn.dataset.wid}/reconcile`, { method: 'POST', body: {} });
          kkToast(`Reconciled ${res.reconciled} orders (${res.updated} updated)`);
          renderOrderRoutingTab(pane, rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });

    pane.querySelectorAll('.rc-os-retry').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const res = await adminApi(`/admin/connect/order-sync/jobs/${btn.dataset.jid}/retry`, { method: 'POST', body: {} });
          kkToast(`Manual retry result: ${res.status || (res.ok ? 'COMPLETED' : 'FAILED')}`);
          renderOrderRoutingTab(pane, rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });

    pane.querySelectorAll('.rc-os-config').forEach((btn) => {
      btn.onclick = () => {
        const box = pane.querySelector('#rcOsConfigBox');
        const wid = btn.dataset.wid;
        box.innerHTML = `
          <div class="card card-pad" style="background:#f8fafc;border:1px solid #cbd5e1">
            <h4 style="margin:0 0 8px">Configure Webhook &amp; Retry Policy — <code>${esc(wid)}</code></h4>
            <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">
              <label style="font-size:12px">Max Retries<input id="cfgMaxRetries" class="input" type="number" min="1" max="15" value="${esc(btn.dataset.max)}" /></label>
              <label style="font-size:12px">Timeout (ms)<input id="cfgTimeoutMs" class="input" type="number" min="1000" max="30000" value="${esc(btn.dataset.timeout)}" /></label>
              <label style="font-size:12px">Base Backoff (ms)<input id="cfgBackoffMs" class="input" type="number" min="250" max="60000" value="${esc(btn.dataset.backoff)}" /></label>
              <label style="font-size:12px">Webhook Callback URL<input id="cfgWebhookUrl" class="input" type="url" placeholder="https://..." value="${esc(btn.dataset.wh)}" /></label>
            </div>
            <div class="row" style="gap:8px;margin-top:10px">
              <button class="btn sm primary" id="cfgSaveBtn">Save Policy</button>
              <button class="btn sm secondary" id="cfgCancelBtn">Cancel</button>
            </div>
          </div>
        `;
        box.querySelector('#cfgCancelBtn').onclick = () => { box.innerHTML = ''; };
        box.querySelector('#cfgSaveBtn').onclick = async () => {
          try {
            await adminApi(`/admin/connect/order-sync/websites/${wid}/settings`, {
              method: 'PUT',
              body: {
                maxRetries: Number(box.querySelector('#cfgMaxRetries').value),
                requestTimeoutMs: Number(box.querySelector('#cfgTimeoutMs').value),
                baseBackoffMs: Number(box.querySelector('#cfgBackoffMs').value),
                webhookCallbackUrl: box.querySelector('#cfgWebhookUrl').value.trim() || undefined,
              },
            });
            kkToast('Retry & webhook policy saved');
            renderOrderRoutingTab(pane, rootBody);
          } catch (e) { kkToast(e.message, 'error'); }
        };
      };
    });

    pane.querySelectorAll('.rc-os-timeline').forEach((btn) => {
      btn.onclick = async () => {
        const box = pane.querySelector('#rcOsTimelineBox');
        try {
          const tl = await adminApi(`/admin/connect/order-sync/orders/${btn.dataset.oid}/timeline`);
          box.innerHTML = `
            <div class="card card-pad" style="background:#f8fafc;border:1px solid #cbd5e1">
              <div class="row" style="justify-content:space-between;align-items:center">
                <h4 style="margin:0">Synchronization Timeline — ${esc(tl.mapping?.rasviyoPublicRef || btn.dataset.oid)}</h4>
                <button class="btn sm secondary" id="closeTlBtn">Close</button>
              </div>
              <p class="muted" style="font-size:12px;margin:4px 0 8px">
                External Order ID: <code>${esc(tl.mapping?.externalOrderId || 'PENDING')}</code> ·
                Idempotency Key: <code>${esc(tl.mapping?.idempotencyKey || '—')}</code> ·
                Correlation ID: <code>${esc(tl.mapping?.correlationId || '—')}</code>
              </p>
              <div class="grid-2" style="gap:10px">
                <div>
                  <strong style="font-size:12px">Status History (${(tl.history || []).length})</strong>
                  <ul style="font-size:12px;padding-left:18px;margin:6px 0">
                    ${(tl.history || []).map((h) => `<li><strong>${esc(h.fromStatus || 'INIT')} → ${esc(h.toStatus)}</strong> (${esc(h.origin)}) · ${new Date(h.occurredAt || h.createdAt).toLocaleTimeString()} ${h.note ? `— ${esc(h.note)}` : ''}</li>`).join('') || '<li>No status transitions recorded.</li>'}
                  </ul>
                </div>
                <div>
                  <strong style="font-size:12px">Outbound Attempts (${(tl.attempts || []).length})</strong>
                  <ul style="font-size:12px;padding-left:18px;margin:6px 0">
                    ${(tl.attempts || []).map((a) => `<li>Attempt #${a.attemptNumber ?? a.attemptNo} (${esc(a.action)}): <strong>${esc(a.outcome)}</strong> · HTTP ${a.httpStatus ?? '—'} · ${a.latencyMs}ms ${a.errorMessage ? `(${esc(a.errorMessage)})` : ''}</li>`).join('') || '<li>No outbound attempts yet.</li>'}
                  </ul>
                </div>
              </div>
            </div>
          `;
          box.querySelector('#closeTlBtn').onclick = () => { box.innerHTML = ''; };
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });
  }

  /* ==================== TAB 7: CONNECTION HEALTH & SELF-HEALING ==================== */
  function renderConnectionHealthTab(pane, rootBody) {
    const health = state.operations?.health || [];
    const errors = state.operations?.integrationErrors || [];
    const events = state.autonomousOverview?.recentSelfHealingEvents || [];

    pane.innerHTML = `
      <div class="grid-2" style="gap:14px;align-items:start">
        <div class="card card-pad">
          <h4 style="margin:0 0 10px">Connector Health Monitor (${health.length})</h4>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Restaurant</th><th>Mode</th><th>Status</th><th>Health</th></tr></thead>
            <tbody>
              ${health.map((h) => `<tr><td><strong>${esc(h.merchantName)}</strong></td><td>${esc(h.integrationMode)}</td><td>${statusPill(h.v4Status)}</td><td><strong>${h.healthScore}%</strong> · ${h.avgLatencyMs}ms</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No connections monitored yet.</td></tr>'}
            </tbody>
          </table></div>

          <h4 style="margin:16px 0 8px">Open Errors (${errors.length})</h4>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Code</th><th>Message</th><th>Status</th></tr></thead>
            <tbody>
              ${errors.map((e) => `<tr><td><span class="badge danger">${esc(e.errorCode)}</span></td><td style="font-size:12px">${esc(e.message)}</td><td>${esc(e.status)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">No integration errors recorded.</td></tr>'}
            </tbody>
          </table></div>
        </div>

        <div class="card card-pad">
          <h4 style="margin:0 0 6px">Self-Healing Integration Engine (${events.length})</h4>
          <p class="muted" style="font-size:12px;margin:0 0 10px">Automatically recovers expired tokens, 429 rate limits, failed sync jobs, duplicate webhooks, and stale leases. Escalates schema drift &amp; unknown errors safely for human review.</p>
          ${
            state.websites.length
              ? `<div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
                   <select id="rcHealSite" class="input" style="flex:1;min-width:140px">${state.websites.map((w) => `<option value="${esc(w.id)}">${esc(w.merchantName)}</option>`).join('')}</select>
                   <select id="rcHealType" class="input" style="flex:1;min-width:160px">
                     <option value="RATE_LIMIT_429">Rate Limit (HTTP 429)</option>
                     <option value="EXPIRED_REFRESHABLE_TOKEN">Expired Refreshable Token</option>
                     <option value="FAILED_SYNC_JOB">Failed Sync Job</option>
                     <option value="EXPIRED_CONNECTOR_LEASE">Expired Connector Lease</option>
                     <option value="SCHEMA_MAPPING_DRIFT">Schema Mapping Drift (Escalate)</option>
                     <option value="INCONSISTENT_ORDER_STATUS">Inconsistent Order Status</option>
                   </select>
                   <button class="btn sm primary" id="rcRunHealBtn">Run Recovery</button>
                 </div>`
              : ''
          }
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Incident</th><th>Action Taken</th><th>Outcome</th></tr></thead>
            <tbody>
              ${events.map((ev) => `<tr><td><strong>${esc(ev.incidentType)}</strong><br/><span class="muted" style="font-size:11px">${esc(ev.websiteId)}</span></td><td style="font-size:12px">${esc(ev.actionTaken)}</td><td>${statusPill(ev.outcome)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">No self-healing incidents triggered yet.</td></tr>'}
            </tbody>
          </table></div>
        </div>
      </div>
    `;

    const healBtn = pane.querySelector('#rcRunHealBtn');
    if (healBtn) {
      healBtn.onclick = async () => {
        try {
          const ev = await adminApi('/admin/connect/autonomous/self-heal', {
            method: 'POST',
            body: { websiteId: pane.querySelector('#rcHealSite').value, incidentType: pane.querySelector('#rcHealType').value },
          });
          kkToast(`Self-heal outcome: ${ev.outcome}`);
          renderConnectHub(rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    }
  }

  /* ==================== TAB 8: AUTHORIZATION VAULT & CONSENTS ==================== */
  function renderAuthorizationVaultTab(pane, rootBody) {
    const creds = state.operations?.credentials || [];
    const consents = state.autonomousOverview?.consents || [];

    pane.innerHTML = `
      <div class="card card-pad" style="margin-bottom:14px">
        <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px">
          <h4 style="margin:0">Encrypted Credential Vault (AES-256-GCM)</h4>
          <span class="rc-security-pill">🔒 Zero Exposure to Mobile or AI</span>
        </div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Restaurant</th><th>Auth Protocol</th><th>Key Reference</th><th>Actions</th></tr></thead>
          <tbody>
            ${creds.map((c) => `<tr><td><strong>${esc(c.merchantName)}</strong></td><td>${esc(c.authMethod)}</td><td><code>${esc(c.apiKey)}</code> · ${esc(c.apiSecretMasked)}</td><td><button class="btn sm secondary" data-rot="${esc(c.websiteId)}">Rotate Keys</button> <button class="btn sm danger" data-rev="${esc(c.websiteId)}">Revoke</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No credentials vaulted yet.</td></tr>'}
          </tbody>
        </table></div>
      </div>

      <div class="card card-pad">
        <h4 style="margin:0 0 8px">Verified Merchant Consent &amp; Domain Ownership (${consents.length})</h4>
        <p class="muted" style="font-size:12px;margin:0 0 12px">Domain matching alone is never treated as authentication. Verified consent is required for zero-configuration Khana Khajana and partner enrollment.</p>
        <div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <input id="rcConsentDomain" class="input" style="flex:1;min-width:200px" placeholder="verified-domain.com" />
          <select id="rcConsentMethod" class="input" style="width:210px">
            <option value="MERCHANT_PORTAL_SIGNIN">Merchant Portal Sign-In</option>
            <option value="DNS_TXT">DNS TXT Verification</option>
            <option value="WELL_KNOWN_TOKEN">.well-known Verification Token</option>
            <option value="FIRST_PARTY_OWNED">First-Party Owned Infrastructure</option>
          </select>
          <button class="btn primary sm" id="rcGrantConsentBtn">Record Verified Consent</button>
        </div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Verified Domain</th><th>Verification Method</th><th>Auto-Publish</th><th>Status</th></tr></thead>
          <tbody>
            ${consents.map((cs) => `<tr><td><code>${esc(cs.verifiedDomain)}</code></td><td>${esc(cs.domainVerificationMethod)}</td><td>${cs.autoPublishApproved ? 'Yes' : 'Approval Required'}</td><td>${statusPill(cs.consentStatus)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No merchant consents recorded yet.</td></tr>'}
          </tbody>
        </table></div>
      </div>
    `;

    pane.querySelectorAll('[data-rot]').forEach((b) => {
      b.onclick = async () => {
        await adminApi(`/admin/connect/websites/${b.dataset.rot}/credentials/rotate`, { method: 'POST', body: {} });
        kkToast('Rotated 256-bit keys');
        renderConnectHub(rootBody);
      };
    });
    pane.querySelectorAll('[data-rev]').forEach((b) => {
      b.onclick = async () => {
        if (!window.confirm('Revoke active API credentials for this restaurant?')) return;
        await adminApi(`/admin/connect/websites/${b.dataset.rev}/credentials/revoke`, { method: 'POST', body: { reason: 'Admin revoked' } });
        kkToast('Credentials revoked');
        renderConnectHub(rootBody);
      };
    });
    pane.querySelector('#rcGrantConsentBtn').onclick = async () => {
      const verifiedDomain = pane.querySelector('#rcConsentDomain').value.trim();
      if (!verifiedDomain) return kkToast('Enter a domain first', 'error');
      try {
        await adminApi('/admin/connect/autonomous/consent', {
          method: 'POST',
          body: { verifiedDomain, domainVerificationMethod: pane.querySelector('#rcConsentMethod').value, autoPublishApproved: true },
        });
        kkToast(`Recorded verified consent for ${verifiedDomain}`);
        renderConnectHub(rootBody);
      } catch (e) { kkToast(e.message, 'error'); }
    };
  }

  /* ==================== TAB 9: SDK SETUP ==================== */
  function renderSdkDocs(pane) {
    const snippets = {
      node: `import { createRasviyoConnectHandler } from '@rasviyo/connect-sdk';

const connect = createRasviyoConnectHandler({
  merchantName: 'My Restaurant',
  websiteUrl: 'https://myrestaurant.com',
  platformType: 'node-express',
  mode: 'SINGLE_TENANT',
  getCatalog, getQuote, createOrder, getOrderStatus, cancelOrder
});
app.use((req, res, next) => connect.nodeListener(req, res));`,
      java: `// packages/rasviyo-connect-sdk/adapters/spring-boot/RasviyoConnectController.java
@RestController
public class RasviyoConnectController {
  @GetMapping("/.well-known/rasviyo-connect.json")
  public Map<String, Object> manifest() { /* advertises capabilities & HMAC endpoints */ }
}`,
      python: `# packages/rasviyo-connect-sdk/adapters/django/rasviyo_connect_views.py
def manifest(request):
    return JsonResponse({"protocol": "rasviyo-connect", "version": "1.0", "capabilities": {"catalog": True, "orderCreate": True}})`,
      openapi: `# packages/rasviyo-connect-sdk/adapters/rest-api/rasviyo-connect-openapi.yaml
openapi: 3.1.0
info:
  title: Rasviyo Connect Standard Restaurant Adapter API
  version: 1.0.0`,
    };

    pane.innerHTML = `
      <div class="card card-pad">
        <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div>
            <h3 style="margin:0">Rasviyo Native SDK Setup</h3>
            <p class="muted" style="margin:3px 0 0;font-size:13px">Install once on any restaurant backend to unlock LEVEL 6–7 zero-configuration pairing when its URL is entered.</p>
          </div>
          <div class="chips">
            <button class="chip sm ${state.activeSdkLang === 'node' ? 'active' : ''}" data-sdklang="node">Node.js / Express</button>
            <button class="chip sm ${state.activeSdkLang === 'java' ? 'active' : ''}" data-sdklang="java">Java Spring Boot</button>
            <button class="chip sm ${state.activeSdkLang === 'python' ? 'active' : ''}" data-sdklang="python">Python Django</button>
            <button class="chip sm ${state.activeSdkLang === 'openapi' ? 'active' : ''}" data-sdklang="openapi">OpenAPI 3.1</button>
          </div>
        </div>
        <pre class="ai-code-block" style="max-height:360px">${esc(snippets[state.activeSdkLang] || snippets.node)}</pre>
      </div>
    `;

    pane.querySelectorAll('[data-sdklang]').forEach((b) => {
      b.onclick = () => {
        state.activeSdkLang = b.dataset.sdklang;
        renderSdkDocs(pane);
      };
    });
  }

  /* ==================== TAB 10: ACTIVITY LOGS ==================== */
  function renderActivityLogsTab(pane) {
    const audits = state.operations?.recentAudits || state.reports?.recentAudits || [];
    const runs = state.autonomousOverview?.recentRuns || [];

    pane.innerHTML = `
      <div class="grid-2" style="gap:14px;align-items:start">
        <div class="card card-pad">
          <h4 style="margin:0 0 10px">Recent Autonomous Runs (${runs.length})</h4>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Website</th><th>Level</th><th>Status</th><th>Started</th></tr></thead>
            <tbody>
              ${runs.map((r) => `<tr><td><strong>${esc(r.profile?.name?.value || r.websiteSummary?.merchantName || r.websiteUrl)}</strong><br/><span class="muted" style="font-size:11px">${esc(r.websiteUrl)}</span></td><td>${levelBadge(r.connectionLevel ?? 0)}</td><td>${statusPill(r.status)}</td><td style="font-size:11px">${esc(new Date(r.createdAt).toLocaleString())}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No autonomous runs yet.</td></tr>'}
            </tbody>
          </table></div>
        </div>

        <div class="card card-pad">
          <h4 style="margin:0 0 10px">Security &amp; Integration Audit History (${audits.length})</h4>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Action</th><th>Summary</th></tr></thead>
            <tbody>
              ${audits.map((a) => `<tr><td><span class="badge info">${esc(a.action)}</span></td><td style="font-size:12px">${esc(a.summary)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">No audit logs recorded yet.</td></tr>'}
            </tbody>
          </table></div>
        </div>
      </div>
    `;
  }

  registerScreens({ 'rasviyo-connect': renderConnectHub });
})();
