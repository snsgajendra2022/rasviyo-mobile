/* ==================== RASVIYO CONNECT V4.0 — CLEAN VISUAL UI ==================== */
(function () {
  const { api: adminApi, esc, money, toast: kkToast, registerScreens } = window.KKIntegrations;

  const V4_MODES = [
    { id: 'NATIVE_SDK', label: 'Native SDK (Auto Pairing)' },
    { id: 'SHARED_BACKEND', label: 'Shared Backend (Multi-Tenant)' },
    { id: 'OFFICIAL_MCP', label: 'Official MCP (Swiggy)' },
    { id: 'REST_API', label: 'REST API' },
    { id: 'GRAPHQL_API', label: 'GraphQL API' },
    { id: 'WOOCOMMERCE', label: 'WooCommerce' },
    { id: 'SHOPIFY', label: 'Shopify' },
    { id: 'CUSTOM_WEBHOOK', label: 'Webhook' },
    { id: 'JSON_FEED', label: 'JSON Menu Feed' },
    { id: 'CSV_FEED', label: 'CSV Menu Feed' },
    { id: 'AI_ASSISTED', label: 'AI Custom Connector' },
    { id: 'REFERRAL_ONLY', label: 'Referral / Browse-Only' },
  ];

  const V4_AUTH_METHODS = [
    { id: 'NATIVE_PAIRING', label: 'Auto Pairing (No manual secret)' },
    { id: 'API_KEY', label: 'API Key' },
    { id: 'API_KEY_AND_SECRET', label: 'API Key + Secret' },
    { id: 'BEARER_TOKEN', label: 'Bearer Token' },
    { id: 'OAUTH2', label: 'OAuth 2.0' },
    { id: 'OAUTH2_PKCE', label: 'OAuth 2.1 + PKCE' },
    { id: 'SIGNED_REQUEST', label: 'Signed Request (HMAC)' },
    { id: 'SERVICE_ACCOUNT', label: 'Service Account' },
    { id: 'NONE', label: 'No Auth (Public Feed / Referral)' },
  ];

  const V4_ACTIVATION_MODES = [
    { id: 'FULL_ORDERING_AND_TRACKING', label: 'Full Ordering & Live Tracking' },
    { id: 'CATALOG_AND_ORDERING', label: 'Menu + Ordering' },
    { id: 'CATALOG_AND_LIVE_PRICING', label: 'Menu + Live Prices (Browse-Only)' },
    { id: 'CATALOG_SYNC_ONLY', label: 'Menu Sync Only (Browse-Only)' },
    { id: 'EXTERNAL_CHECKOUT', label: 'External Checkout' },
    { id: 'REFERRAL_ORDERING', label: 'Referral Link Only' },
    { id: 'RESTAURANT_INFO_ONLY', label: 'Restaurant Info Only' },
  ];

  function statusPill(status) {
    const label = String(status || 'READY').replace(/_/g, ' ');
    let cls = 'warning';
    if (['CONNECTED', 'NATIVE_CONNECTOR_AVAILABLE', 'PROVIDER_DETECTED'].includes(status)) cls = 'success';
    else if (['CONNECTION_TEST_FAILED', 'PROVIDER_ACCESS_DENIED', 'TEMPORARILY_UNAVAILABLE', 'RATE_LIMITED', 'DISCONNECTED'].includes(status)) cls = 'danger';
    return `<span class="badge ${cls}">${esc(label)}</span>`;
  }

  let wizardState = {
    websiteUrl: '',
    discovery: null,
    selectedProviderId: '',
    selectedMode: '',
    selectedAuthMethod: '',
    selectedActivationMode: '',
    website: null,
    syncResult: null,
    testResult: null,
    pkceFlow: null,
    pairingCode: '',
    providers: [],
    backendNeedsRestart: false,
    operations: null,
    aiConfig: null,
    aiDocResult: null,
    aiMapResult: null,
    aiAdapterResult: null,
    aiTestResult: null,
    aiValResult: null,
    aiErrResult: null,
    activeTab: 'wizard',
    activeOpsSubTab: 'health',
    filterMode: '',
    filterSearch: '',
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
      const [wRes, repRes, provRes, opsRes, aiCfg] = await Promise.all([
        adminApi('/admin/connect/websites?pageSize=200'),
        adminApi('/admin/connect/reports'),
        adminApi('/admin/connect/providers').catch(() => null),
        adminApi('/admin/connect/operations').catch(() => null),
        adminApi('/admin/connect/ai/config').catch(() => null),
      ]);
      websitesRes = wRes;
      reports = repRes;
      wizardState.providers = provRes?.providers || [];
      wizardState.backendNeedsRestart = !provRes;
      wizardState.operations = opsRes;
      wizardState.aiConfig = aiCfg;
    } catch (e) {
      body.innerHTML = `<div class="card card-pad"><h3>Website Connect Unavailable</h3><p class="muted">${esc(e.message)}</p></div>`;
      return;
    }

    const s = reports.summary;
    const websites = websitesRes.websites || [];
    const openErrors = (wizardState.operations?.integrationErrors || []).filter((e) => e.status === 'OPEN').length;

    body.innerHTML = `
      <div class="rc-header">
        <div>
          <h2 style="margin:0;font-size:22px">Website Connect</h2>
          <p class="muted" style="margin:3px 0 0;font-size:13px">Connect restaurant websites, Swiggy MCP, WooCommerce, Shopify, feeds, or custom APIs.</p>
        </div>
        <div class="row" style="gap:8px">
          ${websites.length > 0 ? `<button class="btn secondary sm" id="rcBulkSyncBtn">Sync All (${websites.length})</button>` : ''}
          <button class="btn sm" id="rcRefreshBtn">Refresh</button>
        </div>
      </div>

      ${
        wizardState.backendNeedsRestart
          ? `<div class="rc-notice-bar warn">
               <strong>Backend update ready:</strong> Restart your backend server (<code>npm run dev</code>) to activate all 14 V4 providers &amp; live telemetry.
             </div>`
          : ''
      }

      <div class="rc-kpi-grid">
        <div class="rc-kpi-card">
          <div class="rc-kpi-icon orange">🌐</div>
          <div>
            <div class="rc-kpi-lbl">Websites</div>
            <div class="rc-kpi-val">${s.totalConnectedWebsites}</div>
            <div class="rc-kpi-sub">${s.publishedWebsites} live · ${wizardState.providers.length || 14} providers</div>
          </div>
        </div>
        <div class="rc-kpi-card">
          <div class="rc-kpi-icon emerald">🍽️</div>
          <div>
            <div class="rc-kpi-lbl">Menu Catalog</div>
            <div class="rc-kpi-val">${s.totalSyncedFoodItems}</div>
            <div class="rc-kpi-sub">${s.totalSyncedRestaurants} restaurants · ${s.coveredCitiesCount} cities</div>
          </div>
        </div>
        <div class="rc-kpi-card">
          <div class="rc-kpi-icon blue">🧾</div>
          <div>
            <div class="rc-kpi-lbl">Orders &amp; GMV</div>
            <div class="rc-kpi-val">${s.totalRoutedOrders}</div>
            <div class="rc-kpi-sub">${money(s.totalGmvMinor)} routed</div>
          </div>
        </div>
        <div class="rc-kpi-card">
          <div class="rc-kpi-icon ${s.avgHealthScore >= 80 ? 'emerald' : 'amber'}">💚</div>
          <div>
            <div class="rc-kpi-lbl">Network Health</div>
            <div class="rc-kpi-val">${s.avgHealthScore}%</div>
            <div class="rc-kpi-sub">${s.avgLatencyMs}ms avg · ${openErrors} errors</div>
          </div>
        </div>
      </div>

      <div class="rc-tabs">
        <button class="rc-tab ${wizardState.activeTab === 'wizard' ? 'active' : ''}" data-rctab="wizard">Connect Website</button>
        <button class="rc-tab ${wizardState.activeTab === 'websites' ? 'active' : ''}" data-rctab="websites">Connected (${websites.length})</button>
        <button class="rc-tab ${wizardState.activeTab === 'providers' ? 'active' : ''}" data-rctab="providers">Providers (${wizardState.providers.length})</button>
        <button class="rc-tab ${wizardState.activeTab === 'ai' ? 'active' : ''}" data-rctab="ai">AI Assistant</button>
        <button class="rc-tab ${wizardState.activeTab === 'ops' ? 'active' : ''}" data-rctab="ops">Health &amp; Vault${openErrors ? ` (${openErrors})` : ''}</button>
        <button class="rc-tab ${wizardState.activeTab === 'sdk' ? 'active' : ''}" data-rctab="sdk">SDK Setup</button>
      </div>

      <div id="rcTabPane"></div>
    `;

    body.querySelector('#rcRefreshBtn').onclick = () => renderConnectHub(body);
    const bulkBtn = body.querySelector('#rcBulkSyncBtn');
    if (bulkBtn) {
      bulkBtn.onclick = async () => {
        try {
          const res = await adminApi('/admin/connect/websites/bulk-sync', { method: 'POST', body: { concurrency: 10 } });
          kkToast(`Synced ${res.succeeded}/${res.requested} websites`);
          renderConnectHub(body);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    }
    body.querySelectorAll('[data-rctab]').forEach((btn) => {
      btn.onclick = () => {
        wizardState.activeTab = btn.dataset.rctab;
        renderConnectHub(body);
      };
    });

    const pane = body.querySelector('#rcTabPane');
    if (wizardState.activeTab === 'wizard') renderWizard(pane, body);
    else if (wizardState.activeTab === 'providers') renderProvidersRegistry(pane, body);
    else if (wizardState.activeTab === 'websites') renderWebsitesTable(pane, websites, body);
    else if (wizardState.activeTab === 'ai') renderAiStudio(pane);
    else if (wizardState.activeTab === 'ops') renderOperationsPane(pane, body, reports);
    else renderSdkDocs(pane);
  }

  function renderWizard(pane, rootBody) {
    const d = wizardState.discovery;
    const w = wizardState.website;
    const sync = wizardState.syncResult;
    const test = wizardState.testResult;
    const mode = wizardState.selectedMode || d?.recommendedMode || 'NATIVE_SDK';
    const authMethod = wizardState.selectedAuthMethod || d?.recommendedAuthMethod || 'NATIVE_PAIRING';
    const activationMode = wizardState.selectedActivationMode || d?.suggestedActivationMode || 'FULL_ORDERING_AND_TRACKING';
    const isNativeAuto = (mode === 'NATIVE_SDK' || mode === 'SHARED_BACKEND') && Boolean(d?.manifest?.endpoints?.authorize);
    const isFeed = mode === 'JSON_FEED' || mode === 'CSV_FEED';
    const isReferral = mode === 'REFERRAL_ONLY';
    const isMcp = mode === 'OFFICIAL_MCP';
    const isCustomApi = mode === 'REST_API' || mode === 'GRAPHQL_API' || mode === 'AI_ASSISTED';

    const stepNum = w ? 3 : d ? 2 : 1;

    pane.innerHTML = `
      <div class="rc-stepper">
        <div class="rc-step ${stepNum >= 1 ? 'done' : ''}"><span>1</span> Enter URL</div>
        <div class="rc-step-line"></div>
        <div class="rc-step ${stepNum >= 2 ? 'done' : ''}"><span>2</span> Mode &amp; Auth</div>
        <div class="rc-step-line"></div>
        <div class="rc-step ${stepNum >= 3 ? 'done' : ''}"><span>3</span> Sync &amp; Go Live</div>
      </div>

      <div class="card rc-hero-input-card" style="margin-bottom:16px">
        <div class="rc-hero-input-head">
          <h3 style="margin:0;font-size:17px">Enter any restaurant website or platform URL</h3>
          <p class="muted" style="margin:3px 0 0;font-size:13px">We automatically detect Swiggy MCP, Khana Khajana, WooCommerce, Shopify, REST/GraphQL APIs, or feeds.</p>
        </div>
        <div class="rc-url-bar">
          <span class="rc-url-ic">🔗</span>
          <input id="rcDiscoverUrl" class="rc-url-input" placeholder="https://www.swiggy.com or https://myrestaurant.com" value="${esc(wizardState.websiteUrl)}" />
          <button class="btn primary rc-url-btn" id="rcDiscoverBtn">Detect Website →</button>
        </div>

        <div class="rc-quick-grid">
          <button type="button" class="rc-quick-card" id="rcQuickKKBtn">
            <span class="rc-q-ic">🏠</span>
            <div><strong>Khana Khajana Hub</strong><span>Auto 256-bit pairing</span></div>
          </button>
          <button type="button" class="rc-quick-card" id="rcQuickSwiggyBtn">
            <span class="rc-q-ic">🧡</span>
            <div><strong>Swiggy Official MCP</strong><span>62 tools · OAuth 2.1</span></div>
          </button>
          <button type="button" class="rc-quick-card" id="rcQuickWooBtn">
            <span class="rc-q-ic">🛒</span>
            <div><strong>WooCommerce / Shopify</strong><span>Storefront API sync</span></div>
          </button>
          <button type="button" class="rc-quick-card" id="rcQuickFeedBtn">
            <span class="rc-q-ic">📄</span>
            <div><strong>JSON / CSV Menu Feed</strong><span>No API secret needed</span></div>
          </button>
        </div>

        ${
          d
            ? `
          <div class="rc-detect-box">
            <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              <div class="row" style="gap:8px;flex-wrap:wrap">
                ${statusPill(d.v4Status)}
                <span class="badge info">${esc(d.providerName || d.detectedTechnology)}</span>
                ${d.sdkRequired ? '<span class="badge warning">SDK Optional</span>' : '<span class="badge success">No SDK Needed</span>'}
              </div>
              <span class="muted" style="font-size:12px">${d.availability?.latencyMs ?? 0}ms</span>
            </div>
            <div style="margin-top:8px;font-size:13px"><strong>Next step:</strong> ${esc(d.resolutionAction || d.authorizationNotice)}</div>
          </div>
        `
            : ''
        }
      </div>

      ${
        d
          ? `
        <div class="card card-pad" style="margin-bottom:14px">
          <h3 style="margin:0 0 12px">2. Configure Connection</h3>
          <div class="grid-2" style="gap:12px">
            <div>
              <label class="field-lbl">Restaurant / Brand Name</label>
              <input id="rcMerchantName" class="input" value="${esc(d.suggestedMerchantName || d.providerName || '')}" />
            </div>
            <div>
              <label class="field-lbl">Connection Mode</label>
              <select id="rcModeSelect" class="input">
                ${V4_MODES.map((m) => `<option value="${m.id}" ${m.id === mode ? 'selected' : ''}>${esc(m.label)}${m.id === d.recommendedMode ? ' ★' : ''}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="field-lbl">Authentication</label>
              <select id="rcAuthSelect" class="input">
                ${V4_AUTH_METHODS.map((a) => `<option value="${a.id}" ${a.id === authMethod ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="field-lbl">Features to Enable</label>
              <select id="rcActivationSelect" class="input">
                ${V4_ACTIVATION_MODES.map((am) => `<option value="${am.id}" ${am.id === activationMode ? 'selected' : ''}>${esc(am.label)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="rc-auth-box">
            ${
              isNativeAuto
                ? `
              <div style="font-size:13px;font-weight:600;color:#065f46">Automatic 256-bit Pairing Ready — no API secret needed.</div>
              <div class="row" style="gap:8px;margin-top:8px;align-items:flex-end">
                <div style="flex:1">
                  <label class="field-lbl">Optional Pairing Code</label>
                  <input id="rcGrantCode" class="input" placeholder="Leave blank or paste code" value="${esc(wizardState.pairingCode)}" />
                </div>
                ${d.isOwnInfrastructure ? '<button class="btn secondary sm" id="rcGenKKCodeBtn">Generate Code</button>' : ''}
              </div>
            `
                : isMcp
                  ? `
              <div style="font-size:13px;font-weight:600">Swiggy Official MCP (OAuth 2.1 + PKCE)</div>
              <div class="grid-2" style="gap:10px;margin-top:8px">
                <div><label class="field-lbl">MCP Endpoint</label><input id="rcMcpEndpoint" class="input" value="${esc(d.discoveredEndpoints?.mcpEndpoint || 'https://mcp.swiggy.com/food')}" /></div>
                <div><label class="field-lbl">OAuth Token (optional now)</label><input id="rcOauthToken" class="input" type="password" placeholder="Paste OAuth 2.1 token" /></div>
              </div>
              <div class="row" style="gap:8px;margin-top:8px">
                <input id="rcSwiggyClientId" class="input" style="flex:1" placeholder="Swiggy OAuth Client ID (for PKCE)" />
                <button class="btn secondary sm" id="rcBuildPkceBtn">Generate PKCE</button>
              </div>
              ${wizardState.pkceFlow ? `<div class="muted" style="margin-top:8px;font-size:12px">PKCE Challenge: <code>${esc(wizardState.pkceFlow.codeChallenge)}</code></div>` : ''}
            `
                  : isFeed
                    ? `
              <div class="grid-2" style="gap:10px">
                <div><label class="field-lbl">Feed URL</label><input id="rcFeedUrl" class="input" placeholder="${esc(d.websiteUrl)}/menu.${mode === 'CSV_FEED' ? 'csv' : 'json'}" /></div>
                <div><label class="field-lbl">Optional Token</label><input id="rcApiSecret" class="input" type="password" placeholder="Leave blank if public" /></div>
              </div>
            `
                    : isReferral
                      ? `
              <div><label class="field-lbl">Ordering Referral Link</label><input id="rcReferralUrl" class="input" value="${esc(d.websiteUrl)}" /></div>
            `
                      : `
              <div class="grid-2" style="gap:10px">
                ${authMethod === 'API_KEY' || authMethod === 'API_KEY_AND_SECRET' || authMethod === 'SIGNED_REQUEST' || mode === 'WOOCOMMERCE' ? `<div><label class="field-lbl">${mode === 'WOOCOMMERCE' ? 'Consumer Key' : 'API Key'}</label><input id="rcApiKey" class="input" placeholder="Paste key" /></div>` : ''}
                ${authMethod !== 'API_KEY' && authMethod !== 'NONE' ? `<div><label class="field-lbl">${mode === 'WOOCOMMERCE' ? 'Consumer Secret' : 'Secret / Token'}</label><input id="rcApiSecret" class="input" type="password" placeholder="Encrypted on server" /></div>` : ''}
                ${isCustomApi ? `<div><label class="field-lbl">Menu Endpoint</label><input id="rcCustomCatalog" class="input" value="${esc(mode === 'GRAPHQL_API' ? '/graphql' : '/api/menu')}" /></div><div><label class="field-lbl">Orders Endpoint (optional)</label><input id="rcCustomOrders" class="input" placeholder="/api/orders" /></div>` : ''}
              </div>
            `
            }
          </div>

          <div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">
            <button class="btn primary" id="rcConnectAutoBtn">${isNativeAuto ? 'Connect, Sync & Go Live' : 'Connect & Sync'}</button>
            <button class="btn secondary" id="rcConnectOnlyBtn">Save Only</button>
            <button class="btn secondary" id="rcLaunchAiBtn">Need Help? Open AI Assistant →</button>
          </div>
        </div>
      `
          : ''
      }

      ${
        w
          ? `
        <div class="card card-pad">
          <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
            <div>
              <h3 style="margin:0">3. ${esc(w.merchantName)}</h3>
              <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">
                ${statusPill(w.v4Status)}
                <span class="badge info">${esc(w.integrationMode)}</span>
                <span class="badge">${w.orderingSupported ? 'Live Ordering' : 'Browse / Referral'}</span>
              </div>
            </div>
            <div class="row" style="gap:8px">
              <button class="btn secondary sm" id="rcSyncNowBtn">Sync Menu</button>
              <button class="btn secondary sm" id="rcTestNowBtn">Test</button>
              <button class="btn primary sm" id="rcPublishBtn">${w.published ? 'Pause' : 'Go Live'}</button>
            </div>
          </div>
          ${sync ? `<div style="margin-top:10px" class="badge success">Synced ${sync.restaurantsSynced} restaurants &amp; ${sync.itemsSynced} items</div>` : ''}
          ${test ? `<div style="margin-top:10px" class="badge ${test.passed ? 'success' : 'danger'}">${test.passed ? 'Connection Test Passed' : `Test Failed: ${esc(test.v4Status)}`}</div>` : ''}
        </div>
      `
          : ''
      }
    `;

    const runDiscover = async (urlVal) => {
      const targetUrl = (urlVal || pane.querySelector('#rcDiscoverUrl')?.value || '').trim();
      if (!targetUrl) return kkToast('Enter a website URL first', 'error');
      wizardState.websiteUrl = targetUrl;
      try {
        const res = await adminApi('/admin/connect/discover', { method: 'POST', body: { websiteUrl: targetUrl } });
        wizardState.discovery = res;
        wizardState.selectedProviderId = res.providerId || '';
        wizardState.selectedMode = res.recommendedMode || 'REST_API';
        wizardState.selectedAuthMethod = res.recommendedAuthMethod || 'API_KEY';
        wizardState.selectedActivationMode = res.suggestedActivationMode || 'CATALOG_SYNC_ONLY';
        wizardState.website = null;
        wizardState.syncResult = null;
        wizardState.testResult = null;
        kkToast(`Detected ${res.providerName || res.detectedTechnology}`);
        renderWizard(pane, rootBody);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };

    pane.querySelector('#rcDiscoverBtn').onclick = () => runDiscover();
    pane.querySelector('#rcQuickKKBtn').onclick = () => runDiscover(window.location.origin);
    pane.querySelector('#rcQuickSwiggyBtn').onclick = () => runDiscover('https://www.swiggy.com');
    pane.querySelector('#rcQuickWooBtn').onclick = () => {
      wizardState.selectedMode = 'WOOCOMMERCE';
      wizardState.selectedAuthMethod = 'API_KEY_AND_SECRET';
      pane.querySelector('#rcDiscoverUrl').focus();
      kkToast('Enter your WooCommerce or Shopify store URL above and click Detect');
    };
    pane.querySelector('#rcQuickFeedBtn').onclick = () => {
      wizardState.selectedMode = 'JSON_FEED';
      wizardState.selectedAuthMethod = 'NONE';
      pane.querySelector('#rcDiscoverUrl').focus();
      kkToast('Enter your restaurant URL above and click Detect to configure a JSON/CSV feed');
    };

    if (d) {
      pane.querySelector('#rcModeSelect').onchange = (e) => {
        wizardState.selectedMode = e.target.value;
        if (e.target.value === 'REFERRAL_ONLY') {
          wizardState.selectedAuthMethod = 'NONE';
          wizardState.selectedActivationMode = 'REFERRAL_ORDERING';
        } else if (e.target.value === 'JSON_FEED' || e.target.value === 'CSV_FEED') {
          wizardState.selectedAuthMethod = 'NONE';
          wizardState.selectedActivationMode = 'CATALOG_SYNC_ONLY';
        } else if (e.target.value === 'OFFICIAL_MCP') {
          wizardState.selectedAuthMethod = 'OAUTH2_PKCE';
        } else if (e.target.value === 'WOOCOMMERCE') {
          wizardState.selectedAuthMethod = 'API_KEY_AND_SECRET';
        } else if (e.target.value === 'NATIVE_SDK' || e.target.value === 'SHARED_BACKEND') {
          wizardState.selectedAuthMethod = 'NATIVE_PAIRING';
          wizardState.selectedActivationMode = 'FULL_ORDERING_AND_TRACKING';
        }
        renderWizard(pane, rootBody);
      };
      pane.querySelector('#rcAuthSelect').onchange = (e) => {
        wizardState.selectedAuthMethod = e.target.value;
        renderWizard(pane, rootBody);
      };
      pane.querySelector('#rcActivationSelect').onchange = (e) => {
        wizardState.selectedActivationMode = e.target.value;
      };

      const genKKBtn = pane.querySelector('#rcGenKKCodeBtn');
      if (genKKBtn) {
        genKKBtn.onclick = async () => {
          try {
            const p = await adminApi('/admin/connect/khana-khajana/pairing-code', { method: 'POST' });
            wizardState.pairingCode = p.pairingCode;
            kkToast('Pairing code generated');
            renderWizard(pane, rootBody);
          } catch (e) {
            kkToast(e.message, 'error');
          }
        };
      }

      const pkceBtn = pane.querySelector('#rcBuildPkceBtn');
      if (pkceBtn) {
        pkceBtn.onclick = async () => {
          const clientId = (pane.querySelector('#rcSwiggyClientId')?.value || 'swiggy_demo_client').trim();
          try {
            wizardState.pkceFlow = await adminApi('/admin/connect/providers/swiggy/pkce', {
              method: 'POST',
              body: { clientId, redirectUri: `${window.location.origin}/integrations/#rasviyo-connect` },
            });
            kkToast('PKCE challenge generated');
            renderWizard(pane, rootBody);
          } catch (e) {
            kkToast(e.message, 'error');
          }
        };
      }

      const submitConnection = async (autoRun) => {
        const merchantName = (pane.querySelector('#rcMerchantName')?.value || d.suggestedMerchantName || d.providerName || 'Restaurant').trim();
        const payload = {
          websiteUrl: d.websiteUrl,
          merchantName,
          providerId: wizardState.selectedProviderId || d.providerId,
          integrationMode: mode,
          authMethod,
          activationMode: pane.querySelector('#rcActivationSelect')?.value || activationMode,
          autoSync: Boolean(autoRun && !isMcp),
          autoPublish: Boolean(autoRun && isNativeAuto),
        };
        const grant = pane.querySelector('#rcGrantCode')?.value?.trim();
        if (grant) payload.authorizationGrantCode = grant;
        const apiKey = pane.querySelector('#rcApiKey')?.value?.trim();
        if (apiKey) payload.apiKey = apiKey;
        const apiSecret = pane.querySelector('#rcApiSecret')?.value?.trim();
        if (apiSecret) payload.apiSecret = apiSecret;
        const oauthTok = pane.querySelector('#rcOauthToken')?.value?.trim();
        if (oauthTok) payload.oauthAccessToken = oauthTok;
        const mcpEp = pane.querySelector('#rcMcpEndpoint')?.value?.trim();
        if (mcpEp) payload.mcpEndpoint = mcpEp;
        const feedUrl = pane.querySelector('#rcFeedUrl')?.value?.trim();
        if (feedUrl) payload.feedUrl = feedUrl;
        const refUrl = pane.querySelector('#rcReferralUrl')?.value?.trim();
        if (refUrl) payload.referralUrl = refUrl;
        const customCat = pane.querySelector('#rcCustomCatalog')?.value?.trim();
        const customOrd = pane.querySelector('#rcCustomOrders')?.value?.trim();
        if (customCat || customOrd) {
          payload.customEndpoints = {
            ...(customCat ? { catalog: customCat, ...(mode === 'GRAPHQL_API' ? { graphql: customCat } : {}) } : {}),
            ...(customOrd ? { orders: customOrd } : {}),
          };
        }
        try {
          const res = await adminApi('/admin/connect/websites', { method: 'POST', body: payload });
          wizardState.website = res.website;
          wizardState.syncResult = res.syncSummary || null;
          wizardState.testResult = res.testSummary || null;
          kkToast(`Connected ${res.website.merchantName}`);
          renderWizard(pane, rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };

      pane.querySelector('#rcConnectAutoBtn').onclick = () => submitConnection(true);
      pane.querySelector('#rcConnectOnlyBtn').onclick = () => submitConnection(false);
      pane.querySelector('#rcLaunchAiBtn').onclick = () => {
        wizardState.activeTab = 'ai';
        renderConnectHub(rootBody);
      };
    }

    if (w) {
      pane.querySelector('#rcSyncNowBtn').onclick = async () => {
        try {
          wizardState.syncResult = await adminApi(`/admin/connect/websites/${w.id}/sync`, { method: 'POST' });
          kkToast(`Synced ${wizardState.syncResult.itemsSynced} items`);
          renderWizard(pane, rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
      pane.querySelector('#rcTestNowBtn').onclick = async () => {
        try {
          wizardState.testResult = await adminApi(`/admin/connect/websites/${w.id}/test`, { method: 'POST' });
          kkToast(wizardState.testResult.passed ? 'Test passed' : 'Test failed');
          renderWizard(pane, rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
      pane.querySelector('#rcPublishBtn').onclick = async () => {
        try {
          const res = await adminApi(`/admin/connect/websites/${w.id}/publish`, { method: 'POST', body: { published: !w.published } });
          wizardState.website = res.website;
          kkToast(res.website.published ? 'Live on Marketplace!' : 'Paused');
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    }
  }

  function renderProvidersRegistry(pane, rootBody) {
    const providers = wizardState.providers || [];
    if (providers.length === 0) {
      pane.innerHTML = `<div class="card card-pad"><h3>Providers Registry</h3><p class="muted">Restart the backend server (<code>npm run dev</code>) to load all 14 provider profiles.</p></div>`;
      return;
    }
    pane.innerHTML = `
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px">
        ${providers
          .map(
            (p) => `
          <div class="card card-pad" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px">
            <div>
              <div class="row" style="justify-content:space-between;align-items:center">
                <strong>${esc(p.providerName)}</strong>
                <span class="badge info">${esc(p.recommendedMode)}</span>
              </div>
              <div class="muted" style="font-size:12px;margin-top:4px">${p.supportedDomains?.length ? esc(p.supportedDomains.slice(0, 2).join(', ')) : 'Any restaurant domain'}</div>
              <div class="chips" style="margin-top:8px">
                ${p.catalogAccessCapability ? '<span class="badge success">Menu</span>' : ''}
                ${p.orderSubmissionCapability ? '<span class="badge success">Orders</span>' : '<span class="badge warning">Browse Only</span>'}
                ${p.trackingCapability ? '<span class="badge info">Tracking</span>' : ''}
              </div>
            </div>
            <button class="btn secondary sm" style="width:100%" data-use-provider="${esc(p.id)}">Connect →</button>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    pane.querySelectorAll('[data-use-provider]').forEach((btn) => {
      btn.onclick = () => {
        const prov = providers.find((p) => p.id === btn.dataset.useProvider);
        if (!prov) return;
        wizardState.selectedProviderId = prov.id;
        wizardState.selectedMode = prov.recommendedMode;
        wizardState.selectedAuthMethod = prov.authMethods[0] || 'API_KEY';
        wizardState.websiteUrl = prov.id === 'swiggy' ? 'https://www.swiggy.com' : prov.id === 'zomato' ? 'https://www.zomato.com' : window.location.origin;
        wizardState.activeTab = 'wizard';
        renderConnectHub(rootBody);
      };
    });
  }

  function renderWebsitesTable(pane, websites, rootBody) {
    const filtered = websites.filter((w) => {
      if (wizardState.filterMode && (w.integrationMode || w.connectionMode) !== wizardState.filterMode) return false;
      if (wizardState.filterSearch) {
        const q = wizardState.filterSearch.toLowerCase();
        if (!`${w.merchantName} ${w.websiteUrl} ${w.providerName || ''}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    pane.innerHTML = `
      <div class="card card-pad">
        <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap">
          <h3 style="margin:0">Connected Websites (${filtered.length})</h3>
          <div class="row" style="gap:8px">
            <input id="rcFilterSearch" class="input" style="width:200px" placeholder="Search..." value="${esc(wizardState.filterSearch)}" />
            <select id="rcFilterMode" class="input" style="width:160px">
              <option value="">All Modes</option>
              ${V4_MODES.map((m) => `<option value="${m.id}" ${m.id === wizardState.filterMode ? 'selected' : ''}>${esc(m.id)}</option>`).join('')}
            </select>
          </div>
        </div>
        ${
          filtered.length === 0
            ? '<p class="muted">No websites connected yet. Click "Connect Website" to add one.</p>'
            : `<div class="table-wrap"><table class="table">
                 <thead><tr><th>Restaurant</th><th>Mode</th><th>Status</th><th>Synced</th><th>Actions</th></tr></thead>
                 <tbody>
                   ${filtered
                     .map(
                       (w) => `
                     <tr>
                       <td><strong>${esc(w.merchantName)}</strong><br/><span class="muted" style="font-size:11px">${esc(w.websiteUrl)}</span></td>
                       <td><span class="badge info">${esc(w.integrationMode || w.connectionMode)}</span></td>
                       <td>${statusPill(w.v4Status || w.lifecycleState)}</td>
                       <td style="font-size:12px">${w.syncedRestaurantsCount}R · ${w.syncedItemsCount} items</td>
                       <td>
                         <div class="row" style="gap:6px">
                           <button class="btn sm secondary" data-act="sync" data-id="${esc(w.id)}">Sync</button>
                           <button class="btn sm secondary" data-act="test" data-id="${esc(w.id)}">Test</button>
                           <button class="btn sm ${w.published ? 'secondary' : 'primary'}" data-act="pub" data-pub="${w.published ? '0' : '1'}" data-id="${esc(w.id)}">${w.published ? 'Pause' : 'Go Live'}</button>
                           <button class="btn sm danger" data-act="del" data-id="${esc(w.id)}">×</button>
                         </div>
                       </td>
                     </tr>
                   `
                     )
                     .join('')}
                 </tbody>
               </table></div>`
        }
      </div>
    `;

    pane.querySelector('#rcFilterSearch').oninput = (e) => {
      wizardState.filterSearch = e.target.value;
      renderWebsitesTable(pane, websites, rootBody);
    };
    pane.querySelector('#rcFilterMode').onchange = (e) => {
      wizardState.filterMode = e.target.value;
      renderWebsitesTable(pane, websites, rootBody);
    };
    pane.querySelectorAll('[data-act]').forEach((btn) => {
      btn.onclick = async () => {
        const { id, act } = btn.dataset;
        try {
          if (act === 'sync') {
            const r = await adminApi(`/admin/connect/websites/${id}/sync`, { method: 'POST' });
            kkToast(`Synced ${r.itemsSynced} items`);
          } else if (act === 'test') {
            const r = await adminApi(`/admin/connect/websites/${id}/test`, { method: 'POST' });
            kkToast(r.passed ? 'Test passed' : 'Test failed');
          } else if (act === 'pub') {
            await adminApi(`/admin/connect/websites/${id}/publish`, { method: 'POST', body: { published: btn.dataset.pub === '1' } });
            kkToast(btn.dataset.pub === '1' ? 'Now Live!' : 'Paused');
          } else if (act === 'del') {
            await adminApi(`/admin/connect/websites/${id}`, { method: 'DELETE' });
            kkToast('Removed');
          }
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    });
  }

  /* ==================== CLEAN VISUAL AI ASSISTANT (ZERO RAW JSON DUMPS) ==================== */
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
            ? `
          <div style="margin-top:12px">
            <div class="ai-sec-title">Detected API Endpoints</div>
            <div class="ai-ep-grid">
              ${eps.map(([k, v]) => `<div class="ai-ep-row"><span class="ai-ep-key">${esc(k)}</span><code>${esc(v)}</code></div>`).join('')}
            </div>
          </div>
        `
            : ''
        }

        <div class="grid-2" style="gap:10px;margin-top:12px">
          <div class="ai-mini-box ok">
            <div class="ai-sec-title">✅ What Works (${detected.length})</div>
            ${detected.length ? detected.map((c) => `<div class="ai-list-item">• ${esc(c.replace(/_/g, ' '))}</div>`).join('') : '<div class="muted" style="font-size:12px">None yet</div>'}
          </div>
          <div class="ai-mini-box warn">
            <div class="ai-sec-title">⚠️ Missing for Live Orders (${missing.length})</div>
            ${missing
              .map(
                (m) => `
              <div class="ai-list-item">
                <strong>${esc((m.capability || m).toString().replace(/_/g, ' '))}</strong>
                ${m.remediation ? `<div class="muted" style="font-size:11px">${esc(m.remediation)}</div>` : ''}
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        ${
          steps.length
            ? `
          <div style="margin-top:12px">
            <div class="ai-sec-title">Recommended Next Steps</div>
            <ol class="ai-step-list">
              ${steps.slice(0, 4).map((st) => `<li>${esc(st)}</li>`).join('')}
            </ol>
          </div>
        `
            : ''
        }

        <details style="margin-top:10px">
          <summary style="font-size:12px;color:var(--muted);cursor:pointer">View raw JSON (developers)</summary>
          <pre style="margin-top:6px;max-height:180px;overflow:auto;font-size:11px;background:#0f172a;color:#e2e8f0;padding:10px;border-radius:8px">${esc(JSON.stringify(res, null, 2))}</pre>
        </details>
      </div>
    `;
  }

  function renderAiStudio(pane) {
    const cfg = wizardState.aiConfig;
    const mapRes = wizardState.aiMapResult;
    const valRes = wizardState.aiValResult;
    const errRes = wizardState.aiErrResult;
    const tstRes = wizardState.aiTestResult;
    const adpRes = wizardState.aiAdapterResult;

    pane.innerHTML = `
      <div class="card card-pad" style="margin-bottom:14px">
        <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <h3 style="margin:0">AI Integration Assistant</h3>
            <p class="muted" style="margin:2px 0 0;font-size:13px">Paste any restaurant URL or API endpoints to get a clear setup report, field mapping, and starter code.</p>
          </div>
          <span class="badge ${cfg?.configured ? 'success' : 'info'}">${cfg?.configured ? `AI Active · ${esc(cfg.model)}` : 'Built-in Analyzer'}</span>
        </div>
      </div>

      <div class="grid-2" style="gap:14px;align-items:start">
        <div class="card card-pad">
          <h4 style="margin:0 0 10px">1. Analyze Website API</h4>
          <label class="field-lbl">Website URL</label>
          <input id="aiUrl" class="input" value="${esc(wizardState.websiteUrl || 'https://partner-restaurant.example.com')}" />
          <label class="field-lbl" style="margin-top:8px">Restaurant Name</label>
          <input id="aiMerchant" class="input" value="${esc(wizardState.discovery?.suggestedMerchantName || 'Partner Restaurant')}" />
          <label class="field-lbl" style="margin-top:8px">API Endpoints (one per line)</label>
          <textarea id="aiDocsInput" class="input" rows="3" placeholder="/api/v1/restaurants&#10;/api/v1/menu&#10;/api/v1/orders"></textarea>
          <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn primary sm" id="aiAnalyzeBtn">Analyze API</button>
            <button class="btn secondary sm" id="aiGenAdapterBtn">Generate Code</button>
            <button class="btn secondary sm" id="aiGenTestsBtn">Generate Tests</button>
          </div>

          ${renderAiDocVisualCard(wizardState.aiDocResult)}

          ${
            adpRes
              ? `
            <div class="ai-report-card">
              <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px">
                <strong>Generated Adapter: <code>${esc(adpRes.fileName || 'adapter.ts')}</code></strong>
                <button class="btn sm secondary" id="aiCopyCodeBtn">Copy Code</button>
              </div>
              <pre style="max-height:220px;overflow:auto;font-size:11px;background:#0f172a;color:#a7f3d0;padding:10px;border-radius:8px">${esc(adpRes.code)}</pre>
            </div>
          `
              : ''
          }

          ${
            tstRes
              ? `
            <div class="ai-report-card">
              <div class="ai-sec-title">Generated Integration Tests (${(tstRes.testCases || []).length})</div>
              ${(tstRes.testCases || [])
                .map(
                  (tc) => `
                <div class="ai-ep-row" style="margin-bottom:6px">
                  <span class="badge info">${esc(tc.method)}</span>
                  <div style="flex:1">
                    <div style="font-size:12px;font-weight:600">${esc(tc.name)}</div>
                    <code style="font-size:11px">${esc(tc.endpoint)}</code>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : ''
          }
        </div>

        <div class="card card-pad">
          <h4 style="margin:0 0 10px">2. Check Menu JSON &amp; Fix Errors</h4>
          <label class="field-lbl">Sample Menu Item JSON</label>
          <textarea id="aiSampleJson" class="input" rows="4" style="font-family:monospace;font-size:12px">[{"id":"dish_1","dish_name":"Paneer Tikka","price":240,"is_veg":true,"image_url":"https://cdn.example.com/paneer.jpg"}]</textarea>
          <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn primary sm" id="aiValidateBtn">Validate JSON</button>
            <button class="btn secondary sm" id="aiMapBtn">Auto-Map Fields</button>
          </div>

          ${
            valRes
              ? `
            <div class="ai-report-card">
              <div class="row" style="justify-content:space-between;align-items:center">
                <strong>${valRes.valid ? '✅ Menu JSON is Valid' : '❌ Menu JSON Needs Fixes'}</strong>
                <span class="muted" style="font-size:12px">${valRes.itemsInspected} items checked</span>
              </div>
              ${(valRes.issues || []).length ? `<div style="margin-top:8px">${valRes.issues.map((i) => `<div class="ai-list-item"><span class="badge ${i.severity === 'ERROR' ? 'danger' : 'warning'}">${esc(i.severity)}</span> <code>${esc(i.field)}</code> — ${esc(i.message)}</div>`).join('')}</div>` : ''}
              ${(valRes.recommendations || []).map((r) => `<div class="muted" style="font-size:12px;margin-top:6px">💡 ${esc(r)}</div>`).join('')}
            </div>
          `
              : ''
          }

          ${
            mapRes
              ? `
            <div class="ai-report-card">
              <div class="ai-sec-title">Suggested Field Mappings</div>
              <div class="table-wrap"><table class="table">
                <thead><tr><th>Their Field</th><th>→ Rasviyo Field</th><th>Confidence</th></tr></thead>
                <tbody>${(mapRes.mappings || []).map((m) => `<tr><td><code>${esc(m.sourceField)}</code></td><td><code>${esc(m.targetField)}</code></td><td><span class="badge success">${Math.round((m.confidence || 0.9) * 100)}%</span></td></tr>`).join('')}</tbody>
              </table></div>
            </div>
          `
              : ''
          }

          <hr style="margin:14px 0;border:none;border-top:1px solid var(--line)" />
          <label class="field-lbl">Explain an Error Message</label>
          <div class="row" style="gap:8px">
            <input id="aiErrMsg" class="input" placeholder="e.g. HTTP 403 CloudFront WAF or 401 Unauthorized" />
            <button class="btn secondary sm" id="aiDiagBtn">Explain</button>
          </div>
          ${
            errRes
              ? `
            <div class="ai-report-card">
              <div class="row" style="justify-content:space-between"><strong>${esc(errRes.category || 'Diagnosis')}</strong><span class="badge warning">${esc(errRes.severity || 'INFO')}</span></div>
              <p style="font-size:13px;margin:6px 0">${esc(errRes.rootCause)}</p>
              <ol class="ai-step-list">${(errRes.recommendedActions || []).map((a) => `<li>${esc(a)}</li>`).join('')}</ol>
            </div>
          `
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

    pane.querySelector('#aiAnalyzeBtn').onclick = async () => {
      const websiteUrl = pane.querySelector('#aiUrl').value.trim();
      const merchantName = pane.querySelector('#aiMerchant').value.trim();
      const raw = pane.querySelector('#aiDocsInput').value.trim();
      const sampleEndpoints = raw ? raw.split('\n').map((s) => s.trim()).filter(Boolean) : ['/api/menu'];
      try {
        wizardState.aiDocResult = await adminApi('/admin/connect/ai/analyze-docs', {
          method: 'POST',
          body: { websiteUrl, merchantName, sampleEndpoints },
        });
        renderAiStudio(pane);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };
    pane.querySelector('#aiGenAdapterBtn').onclick = async () => {
      try {
        wizardState.aiAdapterResult = await adminApi('/admin/connect/ai/generate-adapter', {
          method: 'POST',
          body: {
            websiteUrl: pane.querySelector('#aiUrl').value.trim(),
            merchantName: pane.querySelector('#aiMerchant').value.trim(),
            targetRuntime: 'node-express',
          },
        });
        renderAiStudio(pane);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };
    pane.querySelector('#aiGenTestsBtn').onclick = async () => {
      try {
        wizardState.aiTestResult = await adminApi('/admin/connect/ai/generate-tests', {
          method: 'POST',
          body: {
            websiteUrl: pane.querySelector('#aiUrl').value.trim(),
            merchantName: pane.querySelector('#aiMerchant').value.trim(),
            integrationMode: wizardState.selectedMode || 'REST_API',
          },
        });
        renderAiStudio(pane);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };
    pane.querySelector('#aiMapBtn').onclick = async () => {
      try {
        const parsed = JSON.parse(pane.querySelector('#aiSampleJson').value);
        const samplePayload = Array.isArray(parsed) ? parsed[0] || {} : parsed;
        wizardState.aiMapResult = await adminApi('/admin/connect/ai/suggest-mappings', {
          method: 'POST',
          body: { entityType: 'MENU_ITEM', samplePayload },
        });
        renderAiStudio(pane);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };
    pane.querySelector('#aiValidateBtn').onclick = async () => {
      try {
        const payload = JSON.parse(pane.querySelector('#aiSampleJson').value);
        wizardState.aiValResult = await adminApi('/admin/connect/ai/validate-response', {
          method: 'POST',
          body: { payload },
        });
        renderAiStudio(pane);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };
    pane.querySelector('#aiDiagBtn').onclick = async () => {
      const message = pane.querySelector('#aiErrMsg').value.trim();
      if (!message) return;
      try {
        wizardState.aiErrResult = await adminApi('/admin/connect/ai/diagnose-error', { method: 'POST', body: { message } });
        renderAiStudio(pane);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };
  }

  function renderOperationsPane(pane, rootBody, reports) {
    const ops = wizardState.operations || {
      health: [],
      integrationErrors: [],
      webhooks: [],
      apiUsage: [],
      orderRouting: [],
      credentials: [],
      recentAudits: reports.recentAudits || [],
    };
    const sub = wizardState.activeOpsSubTab;

    pane.innerHTML = `
      <div class="chips" style="margin-bottom:12px">
        <button class="chip sm ${sub === 'health' ? 'active' : ''}" data-opsub="health">Health (${ops.health.length})</button>
        <button class="chip sm ${sub === 'errors' ? 'active' : ''}" data-opsub="errors">Errors (${ops.integrationErrors.length})</button>
        <button class="chip sm ${sub === 'orders' ? 'active' : ''}" data-opsub="orders">Orders (${ops.orderRouting.length})</button>
        <button class="chip sm ${sub === 'webhooks' ? 'active' : ''}" data-opsub="webhooks">Webhooks (${ops.webhooks.length})</button>
        <button class="chip sm ${sub === 'creds' ? 'active' : ''}" data-opsub="creds">Vault (${ops.credentials.length})</button>
        <button class="chip sm ${sub === 'audit' ? 'active' : ''}" data-opsub="audit">Audit (${ops.recentAudits.length})</button>
      </div>
      <div id="rcOpsBody" class="card card-pad"></div>
    `;

    pane.querySelectorAll('[data-opsub]').forEach((b) => {
      b.onclick = () => {
        wizardState.activeOpsSubTab = b.dataset.opsub;
        renderOperationsPane(pane, rootBody, reports);
      };
    });

    const box = pane.querySelector('#rcOpsBody');
    if (sub === 'health') {
      box.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>Restaurant</th><th>Mode</th><th>Status</th><th>Health</th></tr></thead><tbody>${ops.health.map((h) => `<tr><td><strong>${esc(h.merchantName)}</strong></td><td>${esc(h.integrationMode)}</td><td>${statusPill(h.v4Status)}</td><td>${h.healthScore}% · ${h.avgLatencyMs}ms</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No connections yet.</td></tr>'}</tbody></table></div>`;
    } else if (sub === 'errors') {
      box.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>Code</th><th>Message</th><th>Status</th></tr></thead><tbody>${ops.integrationErrors.map((e) => `<tr><td><span class="badge danger">${esc(e.errorCode)}</span></td><td>${esc(e.message)}</td><td>${esc(e.status)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">No errors recorded.</td></tr>'}</tbody></table></div>`;
    } else if (sub === 'orders') {
      box.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>Order Ref</th><th>Restaurant</th><th>External ID</th><th>Status</th><th>Total</th></tr></thead><tbody>${ops.orderRouting.map((o) => `<tr><td><strong>${esc(o.publicRef || o.universalOrderId)}</strong></td><td>${esc(o.merchantName)}</td><td><code>${esc(o.externalOrderId || 'PENDING')}</code></td><td><span class="badge info">${esc(o.status)}</span></td><td>${money(o.totalMinor)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No orders routed yet.</td></tr>'}</tbody></table></div>`;
    } else if (sub === 'webhooks') {
      box.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>Restaurant</th><th>Callback URL</th><th>Status</th></tr></thead><tbody>${ops.webhooks.map((wh) => `<tr><td>${esc(wh.merchantName)}</td><td><code style="font-size:11px">${esc(wh.webhookUrl)}</code></td><td><span class="badge ${wh.active ? 'success' : 'warning'}">${wh.active ? 'Active' : 'Off'}</span></td></tr>`).join('') || '<tr><td colspan="3" class="muted">No webhooks configured.</td></tr>'}</tbody></table></div>`;
    } else if (sub === 'creds') {
      box.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>Restaurant</th><th>Auth</th><th>Key / Vault</th><th>Actions</th></tr></thead><tbody>${ops.credentials.map((c) => `<tr><td><strong>${esc(c.merchantName)}</strong></td><td>${esc(c.authMethod)}</td><td><code>${esc(c.apiKey)}</code> · ${esc(c.apiSecretMasked)}</td><td><button class="btn sm secondary" data-rot="${esc(c.websiteId)}">Rotate</button> <button class="btn sm danger" data-rev="${esc(c.websiteId)}">Revoke</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No credentials stored.</td></tr>'}</tbody></table></div>`;
      box.querySelectorAll('[data-rot]').forEach((b) => {
        b.onclick = async () => {
          await adminApi(`/admin/connect/websites/${b.dataset.rot}/credentials/rotate`, { method: 'POST', body: {} });
          kkToast('Rotated 256-bit keys');
          renderConnectHub(rootBody);
        };
      });
      box.querySelectorAll('[data-rev]').forEach((b) => {
        b.onclick = async () => {
          await adminApi(`/admin/connect/websites/${b.dataset.rev}/credentials/revoke`, { method: 'POST', body: { reason: 'Admin revoked' } });
          kkToast('Credentials revoked');
          renderConnectHub(rootBody);
        };
      });
    } else {
      box.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>Action</th><th>Summary</th></tr></thead><tbody>${ops.recentAudits.map((a) => `<tr><td><span class="badge info">${esc(a.action)}</span></td><td>${esc(a.summary)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">No audit history yet.</td></tr>'}</tbody></table></div>`;
    }
  }

  function renderSdkDocs(pane) {
    pane.innerHTML = `
      <div class="card card-pad">
        <h3 style="margin:0 0 6px">Native Restaurant SDK</h3>
        <p class="muted" style="font-size:13px">Use <code>@rasviyo/connect-sdk</code> on your own Node.js / Next.js restaurant sites for 1-click auto pairing.</p>
        <pre style="background:#0f172a;color:#e2e8f0;padding:12px;border-radius:10px;font-size:12px;overflow:auto">import { createRasviyoConnectExpressMiddleware } from '@rasviyo/connect-sdk';

app.use(createRasviyoConnectExpressMiddleware({
  merchantName: 'My Restaurant',
  websiteUrl: 'https://myrestaurant.com',
  platformType: 'node-express',
  mode: 'SINGLE_TENANT',
  provider: { getCatalog, getQuote, createOrder, getOrderStatus, cancelOrder }
}));</pre>
      </div>
    `;
  }

  registerScreens({ 'rasviyo-connect': renderConnectHub });
})();
