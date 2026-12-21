/* ==================== RASVIYO CONNECT — INTELLIGENT AUTOMATIC ONBOARDING HUB ==================== */
(function () {
  const { api: adminApi, esc, money, toast: kkToast, registerScreens } = window.KKIntegrations;

  let wizardState = {
    websiteUrl: '',
    discovery: null,
    website: null,
    syncResult: null,
    testResult: null,
    pairingCode: '',
    aiConfig: null,
    aiDocResult: null,
    aiMapResult: null,
    aiAdapterResult: null,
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
      const [wRes, repRes, aiCfg] = await Promise.all([
        adminApi('/admin/connect/websites?pageSize=100'),
        adminApi('/admin/connect/reports'),
        adminApi('/admin/connect/ai/config').catch(() => null),
      ]);
      websitesRes = wRes;
      reports = repRes;
      wizardState.aiConfig = aiCfg;
    } catch (e) {
      body.innerHTML = `<div class="card card-pad"><h3>Rasviyo Connect Unavailable</h3><p class="muted">${esc(e.message)}</p></div>`;
      return;
    }

    const s = reports.summary;
    const websites = websitesRes.websites || [];

    body.innerHTML = `
      <div class="pi-head">
        <div>
          <h2>Rasviyo Connect — Intelligent Restaurant Onboarding (100+ Ready)</h2>
          <p class="muted">Enter Website URL → Detect Connector → Authorize → Auto-Generate 256-Bit Credentials → Sync Data → Test Connection → Activate.</p>
        </div>
        <div class="pi-actions">
          <button class="btn secondary sm" id="rcBulkSyncBtn">Bulk Sync All (${websites.length})</button>
          <button class="btn sm" id="rcRefreshBtn">Refresh</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-label">Connected Websites</div><div class="kpi-val">${s.totalConnectedWebsites}</div><div class="kpi-sub">${s.publishedWebsites} Active · ${s.multiTenantHubs} Multi-Tenant Hubs</div></div>
        <div class="kpi"><div class="kpi-label">Synced Restaurants &amp; Items</div><div class="kpi-val">${s.totalSyncedRestaurants} / ${s.totalSyncedFoodItems}</div><div class="kpi-sub">${s.coveredCitiesCount} Cities · ${s.coveredPinCodesCount} PIN Codes</div></div>
        <div class="kpi"><div class="kpi-label">Routed Orders &amp; GMV</div><div class="kpi-val">${s.totalRoutedOrders}</div><div class="kpi-sub">${money(s.totalGmvMinor)} · POS &amp; Kitchen TV Synced</div></div>
        <div class="kpi"><div class="kpi-label">Network Health</div><div class="kpi-val">${s.avgHealthScore}%</div><div class="kpi-sub">Avg Latency ${s.avgLatencyMs}ms · ${s.degradedWebsites} Degraded</div></div>
      </div>

      <div class="chips" style="margin:14px 0">
        <button class="chip ${wizardState.activeTab === 'wizard' ? 'active' : ''}" data-rctab="wizard">1. Automatic Connection Wizard</button>
        <button class="chip ${wizardState.activeTab === 'websites' ? 'active' : ''}" data-rctab="websites">2. Connected Websites (${websites.length})</button>
        <button class="chip ${wizardState.activeTab === 'ai' ? 'active' : ''}" data-rctab="ai">3. AI Onboarding &amp; Adapter Studio</button>
        <button class="chip ${wizardState.activeTab === 'sdk' ? 'active' : ''}" data-rctab="sdk">4. SDK &amp; Deployment Workflow</button>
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
    const verifiedReady = Boolean(
      w?.verification?.healthVerified && w?.verification?.catalogVerified && w?.verification?.orderConnectivityVerified
    );

    const stepStatus = (done, current) =>
      done ? 'background:#16a34a;color:#fff' : current ? 'background:var(--primary);color:#fff' : 'background:#f1f5f9;color:#475569';

    pane.innerHTML = `
      <div class="card card-pad">
        <h3>Intelligent Automatic Onboarding Wizard</h3>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 16px;font-size:12px">
          <span style="padding:4px 10px;border-radius:999px;${stepStatus(Boolean(wizardState.websiteUrl), !d)}">1. Website URL</span>
          <span style="padding:4px 10px;border-radius:999px;${stepStatus(Boolean(d), Boolean(wizardState.websiteUrl && !d))}">2. Detect Connector</span>
          <span style="padding:4px 10px;border-radius:999px;${stepStatus(Boolean(w), Boolean(d && !w))}">3. Authorize &amp; Auto-Credentials</span>
          <span style="padding:4px 10px;border-radius:999px;${stepStatus(Boolean(w?.lastSyncedAt || sync), Boolean(w && !w.lastSyncedAt))}">4. Synchronize Data</span>
          <span style="padding:4px 10px;border-radius:999px;${stepStatus(verifiedReady, Boolean(w?.lastSyncedAt && !verifiedReady))}">5. Test Connection</span>
          <span style="padding:4px 10px;border-radius:999px;${stepStatus(Boolean(w?.published), Boolean(verifiedReady && !w?.published))}">6. Activate Live</span>
        </div>

        <div class="grid-2" style="gap:16px">
          <!-- STEP 1 & 2: URL + AUTO-DETECTION -->
          <div class="card card-pad" style="background:var(--canvas)">
            <h4>Step 1 &amp; 2 — Website URL &amp; Automatic Tech / Capability Detection</h4>
            <div class="field">
              <label>Restaurant Website URL <span class="req">*</span></label>
              <input id="rcUrlInput" value="${esc(wizardState.websiteUrl)}" placeholder="e.g. ${esc(window.location.origin)} or https://order.myrestaurant.in" />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn sm" id="rcDiscoverBtn">Detect Compatible Connector</button>
              <button class="btn secondary sm" id="rcUseKhanaBtn">Detect Khana Khajana Hub (${esc(window.location.origin)})</button>
            </div>

            ${d ? `
              <div style="margin-top:14px;padding:12px;border-radius:10px;border:1px solid ${d.compatible ? '#86efac' : '#fde68a'};background:#fff">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                  <strong>${d.compatible ? '<span class="badge success">Compatible Connector Verified</span>' : '<span class="badge warning">Connector Not Found — Guided Path Ready</span>'}</strong>
                  <span class="badge info">${esc(d.connectionMode)}</span>
                </div>
                <div style="margin-top:8px;font-size:13px"><strong>Detected Technology:</strong> ${esc(d.detectedTechnology || 'Unknown')}</div>
                ${d.suggestedMerchantName ? `<div style="margin-top:4px;font-size:13px"><strong>Auto-Detected Brand:</strong> ${esc(d.suggestedMerchantName)}</div>` : ''}
                ${d.recommendedPath === 'CENTRALIZED_MULTI_TENANT_HUB' ? `
                  <div style="margin-top:8px;padding:8px;border-radius:6px;background:#eff6ff;border:1px solid #bfdbfe;font-size:12px">
                    <strong>Single Centralized Multi-Tenant Integration:</strong> Connecting this hub once automatically synchronizes all restaurants &amp; branches on this backend.
                  </div>
                ` : ''}
                <p class="muted" style="font-size:12px;margin-top:8px">${esc(d.authorizationNotice)}</p>
                ${d.detectedCapabilities?.length ? `
                  <div style="margin-top:8px;font-size:12px"><strong>Detected Capabilities:</strong><br>
                    ${d.detectedCapabilities.map((c) => `<span class="badge success" style="margin:2px">${esc(c)}</span>`).join('')}
                  </div>
                ` : ''}
                ${d.missingCapabilities?.length ? `
                  <div style="margin-top:8px;font-size:12px"><strong>Exact Missing Capabilities:</strong><br>
                    ${d.missingCapabilities.map((c) => `<span class="badge danger" style="margin:2px">${esc(c)}</span>`).join('')}
                  </div>
                ` : ''}
              </div>
            ` : ''}
          </div>

          <!-- STEP 3: AUTOMATIC AUTHORIZATION & CREDENTIAL GENERATION (NO UNNECESSARY MANUAL SETUP) -->
          <div class="card card-pad" style="background:var(--canvas)">
            <h4>Step 3 — Secure Authorization &amp; Automatic Setup</h4>
            ${!d ? `
              <p class="muted" style="font-size:13px">Enter a restaurant website URL on the left and click <strong>Detect Compatible Connector</strong>. Rasviyo will automatically identify Khana Khajana hubs, SDK deployments, technology stack, and capabilities.</p>
            ` : d.compatible ? `
              <div style="padding:12px;border-radius:8px;border:1px solid #bbf7d0;background:#f0fdf4;margin-bottom:12px;font-size:12px">
                <strong>Zero Manual Credentials Needed:</strong><br>
                • Restaurant name, brand profile, logo, address &amp; branches auto-populate after authorization.<br>
                • Unique integration ID, API key &amp; 256-bit API secret are generated automatically.<br>
                • Credentials are established securely on both systems &amp; encrypted with <strong>AES-256-GCM</strong> (server-side master key).
              </div>
              <div class="field">
                <label>One-Time Merchant Pairing Grant Code (Optional — for paired approval)</label>
                <div style="display:flex;gap:8px">
                  <input id="rcGrantInput" type="password" value="${esc(wizardState.pairingCode)}" placeholder="Optional one-time pairing code" />
                  ${d.isOwnInfrastructure ? `<button class="btn secondary sm" id="rcGenPairBtn" type="button">Issue 1-Time Code</button>` : ''}
                </div>
              </div>
              <button class="btn sm" id="rcAutoConnectBtn">Authorize &amp; Auto-Generate 256-Bit Credentials</button>
            ` : `
              ${d.isOwnInfrastructure ? `
                <div style="padding:10px;border-radius:8px;border:1px solid #bfdbfe;background:#eff6ff;margin-bottom:12px;font-size:12px">
                  <strong>Own Infrastructure Detected:</strong> Deploy <code>@rasviyo/connect-sdk</code> using the approved deployment workflow in Tab 4, then re-run Detect Connector for zero-config onboarding.
                </div>
              ` : `
                <div style="padding:10px;border-radius:8px;border:1px solid #fde68a;background:#fffbeb;margin-bottom:12px;font-size:12px">
                  <strong>Incompatible / Third-Party Website:</strong> Rasviyo will never modify external sites without authorization and never fabricates random third-party credentials.
                </div>
              `}
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
                <button class="btn sm" id="rcLaunchAiBtn">Launch AI-Assisted Onboarding &amp; Adapter Generator</button>
                ${d.isOwnInfrastructure ? `<button class="btn secondary sm" id="rcOpenSdkBtn">Open Approved SDK Workflow</button>` : ''}
              </div>

              <details style="border:1px solid var(--line);border-radius:8px;padding:10px;background:#fff">
                <summary style="cursor:pointer;font-weight:600;font-size:13px">Advanced Fallback: Third-Party Provider-Issued Credentials</summary>
                <div style="margin-top:10px">
                  <div class="field">
                    <label>Merchant / Provider Brand Name <span class="req">*</span></label>
                    <input id="rcNameInput" value="${esc(d.suggestedMerchantName || '')}" placeholder="Authorized third-party brand name" />
                  </div>
                  <div class="field">
                    <label>Provider-Issued API Key / Client ID</label>
                    <input id="rcApiKeyInput" placeholder="Issued by authorized provider" />
                  </div>
                  <div class="field">
                    <label>Provider-Issued API Secret (Auto-Encrypted AES-256-GCM) <span class="req">*</span></label>
                    <input id="rcSecretInput" type="password" placeholder="Paste authorized provider secret (min 8 chars)" />
                  </div>
                  <button class="btn secondary sm" id="rcManualAuthBtn">Encrypt &amp; Save Provider Credentials</button>
                </div>
              </details>
            `}
          </div>
        </div>

        ${w ? `
          <div class="card card-pad" style="margin-top:16px;border:2px solid ${verifiedReady ? '#16a34a' : 'var(--primary)'}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
              <div style="display:flex;gap:12px;align-items:center">
                ${w.brandProfile?.logoUrl ? `<img src="${esc(w.brandProfile.logoUrl)}" alt="" style="width:48px;height:48px;border-radius:10px;object-fit:cover;border:1px solid var(--line)" />` : ''}
                <div>
                  <h4 style="margin:0">${esc(w.brandProfile?.brandName || w.merchantName)} <span class="muted" style="font-weight:400;font-size:12px">(${esc(w.id)})</span></h4>
                  <div class="muted" style="font-size:12px;margin-top:2px">
                    ${esc(w.brandProfile?.address || '')}${w.brandProfile?.city ? ` · ${esc(w.brandProfile.city)}` : ''}${w.brandProfile?.state ? `, ${esc(w.brandProfile.state)}` : ''}${w.brandProfile?.country ? `, ${esc(w.brandProfile.country)}` : ''} · Branches: <strong>${w.syncedBranchesCount}</strong>
                  </div>
                  <div class="muted" style="font-size:12px;margin-top:4px">
                    Credential: <code>${esc(w.apiKey)}</code> · <span class="badge ${w.credentialStatus === 'ACTIVE' ? 'success' : 'danger'}">${esc(w.credentialStatus)} v${w.keyVersion}</span> · ${esc(w.credentialSource)} · ${esc(w.encryptionAlgorithm)}
                  </div>
                  <div class="muted" style="font-size:11px;margin-top:2px">
                    API Secret: <code>${esc(w.apiSecretMasked)}</code> · Webhook Secret: <code>${esc(w.webhookSecretMasked)}</code> · Webhook URL: <code>${esc(w.webhookCallbackUrl)}</code>
                  </div>
                </div>
              </div>

              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn secondary sm" id="rcStepSyncBtn">Step 4: Sync Data</button>
                <button class="btn secondary sm" id="rcStepTestBtn">Step 5: Test Connection</button>
                <button class="btn secondary sm" id="rcRotateBtn">Rotate Keys</button>
                <button class="btn danger sm" id="rcRevokeBtn">Revoke</button>
                <button class="btn sm" id="rcStepPublishBtn" ${(!verifiedReady && !w.published) ? 'disabled title="Complete Sync & Test Connection first"' : ''}>
                  ${w.published ? 'Active Live ✓ (Pause)' : 'Step 6: Activate Live'}
                </button>
              </div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;font-size:12px">
              <span class="badge ${w.verification?.healthVerified ? 'success' : 'warning'}">Health: ${w.verification?.healthVerified ? 'Verified ✓' : 'Pending'}</span>
              <span class="badge ${w.verification?.catalogVerified ? 'success' : 'warning'}">Catalog Access: ${w.verification?.catalogVerified ? 'Verified ✓' : 'Pending'}</span>
              <span class="badge ${w.verification?.quoteVerified ? 'success' : 'warning'}">Live Quote: ${w.verification?.quoteVerified ? 'Verified ✓' : 'Pending'}</span>
              <span class="badge ${w.verification?.orderConnectivityVerified ? 'success' : 'warning'}">Order Connectivity: ${w.verification?.orderConnectivityVerified ? 'Verified ✓' : 'Pending'}</span>
            </div>

            ${sync ? `<p style="margin-top:10px" class="badge success">Synced ${sync.restaurantsSynced} restaurants, ${sync.branchesSynced} branches, ${sync.categoriesSynced} categories, ${sync.itemsSynced} items (${sync.latencyMs}ms)</p>` : ''}
            ${test ? `<p style="margin-top:8px" class="badge ${test.passed ? 'success' : 'danger'}">Test ${test.passed ? 'PASSED' : 'FAILED'} — Health ${test.healthCheck.latencyMs}ms · Catalog ${test.catalogCheck?.restaurantsFound ?? 0}r/${test.catalogCheck?.itemsFound ?? 0}i · ${esc(test.quoteCheck.message)}</p>` : ''}
          </div>
        ` : ''}
      </div>
    `;

    const runDiscover = async (url) => {
      if (!url) return kkToast('Enter a valid website URL first.', 'error');
      wizardState.websiteUrl = url;
      try {
        wizardState.discovery = await adminApi('/admin/connect/discover', { method: 'POST', body: { websiteUrl: url } });
        kkToast(
          wizardState.discovery.compatible
            ? `Verified: ${wizardState.discovery.detectedTechnology}`
            : `Detected ${wizardState.discovery.detectedTechnology} — review missing capabilities or launch AI Onboarding.`
        );
        renderWizard(pane, rootBody);
      } catch (e) {
        kkToast(e.message, 'error');
      }
    };

    pane.querySelector('#rcDiscoverBtn').onclick = () => runDiscover(pane.querySelector('#rcUrlInput').value.trim());
    pane.querySelector('#rcUseKhanaBtn').onclick = () => runDiscover(window.location.origin);

    const genPairBtn = pane.querySelector('#rcGenPairBtn');
    if (genPairBtn) {
      genPairBtn.onclick = async () => {
        try {
          const res = await adminApi('/admin/connect/khana-khajana/pairing-code', { method: 'POST' });
          wizardState.pairingCode = res.grantCode;
          kkToast(`One-time pairing code generated (valid 15m)`);
          renderWizard(pane, rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    }

    const autoBtn = pane.querySelector('#rcAutoConnectBtn');
    if (autoBtn) {
      autoBtn.onclick = async () => {
        const grantCode = pane.querySelector('#rcGrantInput')?.value.trim() || '';
        try {
          const res = await adminApi('/admin/connect/websites', {
            method: 'POST',
            body: {
              websiteUrl: d.websiteUrl,
              connectionMode: d.connectionMode,
              ...(grantCode ? { authorizationGrantCode: grantCode } : {}),
            },
          });
          wizardState.website = res.website;
          wizardState.pairingCode = '';
          wizardState.syncResult = null;
          wizardState.testResult = null;
          kkToast(`Auto-generated 256-bit AES-256-GCM credentials (${res.website.apiKey})! Now run Sync & Test.`);
          renderWizard(pane, rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    }

    const launchAiBtn = pane.querySelector('#rcLaunchAiBtn');
    if (launchAiBtn) {
      launchAiBtn.onclick = () => {
        wizardState.activeTab = 'ai';
        renderConnectHub(rootBody);
      };
    }

    const openSdkBtn = pane.querySelector('#rcOpenSdkBtn');
    if (openSdkBtn) {
      openSdkBtn.onclick = () => {
        wizardState.activeTab = 'sdk';
        renderConnectHub(rootBody);
      };
    }

    const manualBtn = pane.querySelector('#rcManualAuthBtn');
    if (manualBtn) {
      manualBtn.onclick = async () => {
        const merchantName = pane.querySelector('#rcNameInput').value.trim();
        const apiKey = pane.querySelector('#rcApiKeyInput').value.trim();
        const apiSecret = pane.querySelector('#rcSecretInput').value.trim();
        if (!apiSecret) return kkToast('Provider-issued API secret is required.', 'error');
        try {
          const res = await adminApi('/admin/connect/websites', {
            method: 'POST',
            body: {
              websiteUrl: d.websiteUrl,
              merchantName: merchantName || undefined,
              connectionMode: 'CUSTOM_AI_MAPPED',
              ...(apiKey ? { apiKey } : {}),
              apiSecret,
            },
          });
          wizardState.website = res.website;
          wizardState.syncResult = null;
          wizardState.testResult = null;
          kkToast(`Encrypted provider-issued credentials with AES-256-GCM!`);
          renderWizard(pane, rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
    }

    if (w) {
      pane.querySelector('#rcRotateBtn').onclick = async () => {
        try {
          const rot = await adminApi(`/admin/connect/websites/${w.id}/credentials/rotate`, { method: 'POST' });
          wizardState.website = { ...w, apiKey: rot.apiKey, keyVersion: rot.keyVersion, apiSecretMasked: rot.apiSecretMasked, webhookSecretMasked: rot.webhookSecretMasked };
          kkToast(`Rotated to v${rot.keyVersion} (${rot.apiKey}) on both systems!`);
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
      pane.querySelector('#rcRevokeBtn').onclick = async () => {
        if (!confirm(`Revoke credentials for ${w.merchantName}? This immediately pauses sync and ordering.`)) return;
        try {
          const rev = await adminApi(`/admin/connect/websites/${w.id}/credentials/revoke`, {
            method: 'POST',
            body: { reason: 'Revoked from Super Admin Hub' },
          });
          wizardState.website = { ...w, credentialStatus: rev.credentialStatus, published: false, lifecycleState: 'PAUSED', apiSecretMasked: 'REVOKED', webhookSecretMasked: 'REVOKED' };
          kkToast(`Credentials revoked for ${w.merchantName}.`);
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
      pane.querySelector('#rcStepSyncBtn').onclick = async () => {
        try {
          wizardState.syncResult = await adminApi(`/admin/connect/websites/${w.id}/sync`, { method: 'POST', body: { syncType: 'FULL' } });
          const refreshed = await adminApi('/admin/connect/websites?pageSize=100');
          wizardState.website = (refreshed.websites || []).find((x) => x.id === w.id) || w;
          kkToast(`Synced ${wizardState.syncResult.itemsSynced} food items & auto-populated brand/branch info!`);
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
      pane.querySelector('#rcStepTestBtn').onclick = async () => {
        try {
          wizardState.testResult = await adminApi(`/admin/connect/websites/${w.id}/test`, { method: 'POST' });
          const refreshed = await adminApi('/admin/connect/websites?pageSize=100');
          wizardState.website = (refreshed.websites || []).find((x) => x.id === w.id) || w;
          kkToast(wizardState.testResult.passed ? 'Live catalog, quote & order connectivity verified!' : 'Connection test failed.', wizardState.testResult.passed ? 'info' : 'error');
          renderConnectHub(rootBody);
        } catch (e) {
          kkToast(e.message, 'error');
        }
      };
      pane.querySelector('#rcStepPublishBtn').onclick = async () => {
        try {
          const res = await adminApi(`/admin/connect/websites/${w.id}/publish`, { method: 'POST', body: { published: !w.published } });
          wizardState.website = res.website;
          kkToast(res.website.published ? 'Activated live on Rasviyo Customer Web & Mobile App!' : 'Website paused.');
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
        ${websites.length === 0 ? '<p class="muted">No websites connected yet. Use the Automatic Connection Wizard to onboard Khana Khajana or any compatible restaurant website.</p>' : `
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr><th>Brand &amp; URL</th><th>Mode &amp; Tech</th><th>Credentials (AES-256-GCM)</th><th>Verification</th><th>Synced</th><th>Health</th><th>Actions</th></tr>
              </thead>
              <tbody>
                ${websites.map((w) => {
                  const vOk = w.verification?.healthVerified && w.verification?.catalogVerified && w.verification?.orderConnectivityVerified;
                  return `
                  <tr>
                    <td><strong>${esc(w.brandProfile?.brandName || w.merchantName)}</strong><br><span class="muted" style="font-size:12px">${esc(w.websiteUrl)}</span></td>
                    <td><span class="badge info">${esc(w.connectionMode)}</span><br><span class="muted" style="font-size:11px">${esc(w.detectedTechnology || w.platformRuntime)}</span></td>
                    <td style="font-size:11px"><code>${esc(w.apiKey || '')}</code><br><span class="badge ${w.credentialStatus === 'ACTIVE' ? 'success' : 'danger'}">${esc(w.credentialStatus || 'ACTIVE')} v${w.keyVersion || 1}</span> · ${esc(w.credentialSource || 'AUTO_GENERATED')}</td>
                    <td><span class="badge ${w.published ? 'success' : vOk ? 'info' : 'warning'}">${w.published ? 'ACTIVE LIVE' : vOk ? 'VERIFIED' : 'UNVERIFIED'}</span></td>
                    <td>${w.syncedRestaurantsCount} rest · ${w.syncedItemsCount} items</td>
                    <td>${w.healthScore}% (${w.avgLatencyMs}ms)</td>
                    <td style="white-space:nowrap">
                      <button class="btn secondary sm" data-sync="${w.id}">Sync</button>
                      <button class="btn secondary sm" data-test="${w.id}">Test</button>
                      <button class="btn secondary sm" data-rotate="${w.id}">Rotate</button>
                      <button class="btn danger sm" data-revoke="${w.id}">Revoke</button>
                      <button class="btn sm" data-pub="${w.id}" data-next="${!w.published}">${w.published ? 'Pause' : 'Activate'}</button>
                    </td>
                  </tr>
                `;
                }).join('')}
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
          kkToast(r.passed ? `Verified! Health ${r.healthCheck.latencyMs}ms · Catalog ${r.catalogCheck?.itemsFound ?? 0} items` : 'Verification failed');
          renderConnectHub(rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });
    pane.querySelectorAll('[data-rotate]').forEach((b) => {
      b.onclick = async () => {
        try {
          const r = await adminApi(`/admin/connect/websites/${b.dataset.rotate}/credentials/rotate`, { method: 'POST' });
          kkToast(`Rotated to v${r.keyVersion} (${r.apiKey})`);
          renderConnectHub(rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });
    pane.querySelectorAll('[data-revoke]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Revoke credentials and immediately pause this integration?')) return;
        try {
          await adminApi(`/admin/connect/websites/${b.dataset.revoke}/credentials/revoke`, { method: 'POST', body: { reason: 'Revoked via Websites Table' } });
          kkToast('Credentials revoked');
          renderConnectHub(rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });
    pane.querySelectorAll('[data-pub]').forEach((b) => {
      b.onclick = async () => {
        try {
          await adminApi(`/admin/connect/websites/${b.dataset.pub}/publish`, { method: 'POST', body: { published: b.dataset.next === 'true' } });
          kkToast('Activation status updated');
          renderConnectHub(rootBody);
        } catch (e) { kkToast(e.message, 'error'); }
      };
    });
  }

  function renderAiStudio(pane) {
    const cfg = wizardState.aiConfig;
    const preUrl = wizardState.discovery?.websiteUrl || wizardState.websiteUrl || 'https://api.custombistro.in';
    const preName = wizardState.discovery?.suggestedMerchantName || 'Custom Bistro';

    pane.innerHTML = `
      <div class="card card-pad" style="margin-bottom:14px;background:${cfg?.configured ? '#f0fdf4' : '#f8fafc'}">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <strong>Server-Side AI Engine (from <code>backend/.env</code>):</strong>
            <span class="badge ${cfg?.configured ? 'success' : 'info'}">${cfg?.configured ? `Active LLM (${esc(cfg.model)} @ ${esc(cfg.urlHost)})` : 'Deterministic Analyzer (Ready)'}</span>
          </div>
          <span class="muted" style="font-size:12px">${esc(cfg?.note || 'Configure AI_API_URL, AI_API_KEY, AI_MODEL in backend/.env')}</span>
        </div>
      </div>

      <div class="grid-2" style="gap:16px">
        <div class="card card-pad">
          <h4>1. AI-Assisted API Doc Analysis &amp; Endpoint Mapping</h4>
          <p class="muted" style="font-size:12px">Inspect authorized OpenAPI JSON or endpoint list to detect capabilities, gaps, and endpoint mappings.</p>
          <div class="field"><label>Website URL</label><input id="aiDocUrl" value="${esc(preUrl)}" /></div>
          <div class="field"><label>Merchant Name</label><input id="aiDocName" value="${esc(preName)}" /></div>
          <div class="field"><label>Authorized API Spec / Endpoints</label><textarea id="aiDocSpec" rows="4">GET /v1/restaurants\nGET /v1/menus\nPOST /v1/quotes\nPOST /v1/orders\nGET /v1/orders/{id}</textarea></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn sm" id="aiRunDocBtn">Analyze Authorized API Docs</button>
            <select id="aiRuntimeSelect" style="width:auto">
              <option value="node-express">Node.js / Express Adapter</option>
              <option value="nextjs">Next.js App Router Adapter</option>
              <option value="laravel">Laravel (PHP) Adapter</option>
            </select>
            <button class="btn secondary sm" id="aiGenAdapterBtn">Generate Adapter for Review</button>
          </div>
          <pre id="aiDocOut" style="margin-top:10px;max-height:240px;overflow:auto;font-size:11px;background:#f8f6f3;padding:10px;border-radius:8px">${wizardState.aiAdapterResult ? esc(wizardState.aiAdapterResult.adapterCode) : wizardState.aiDocResult ? esc(JSON.stringify(wizardState.aiDocResult, null, 2)) : 'Analysis or generated adapter code will appear here...'}</pre>
        </div>

        <div class="card card-pad">
          <h4>2. AI Field Mapping &amp; Error Diagnosis</h4>
          <div class="field"><label>Sample Restaurant Menu Item JSON</label><textarea id="aiSampleJson" rows="4">{"dish_id":"d101","dish_name":"Paneer Tikka","sale_price":295,"is_available":true,"stock_qty":14,"food_type":"veg","img_url":"https://cdn.site/paneer.jpg"}</textarea></div>
          <button class="btn sm" id="aiRunMapBtn">Auto-Generate Field Mappings</button>
          <div class="field" style="margin-top:12px"><label>Paste Sync / Order Error Message</label><input id="aiErrInput" value="HTTP 409 STALE_PRICE: Price changed on restaurant POS" /></div>
          <button class="btn secondary sm" id="aiRunErrBtn">Diagnose Sync Error</button>
          <pre id="aiMapOut" style="margin-top:10px;max-height:240px;overflow:auto;font-size:11px;background:#f8f6f3;padding:10px;border-radius:8px">${wizardState.aiMapResult || wizardState.aiErrResult ? esc(JSON.stringify(wizardState.aiMapResult || wizardState.aiErrResult, null, 2)) : 'Mapping or diagnosis output will appear here...'}</pre>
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
            detectedTechnology: wizardState.discovery?.detectedTechnology,
          },
        });
        wizardState.aiDocResult = res;
        wizardState.aiAdapterResult = null;
        pane.querySelector('#aiDocOut').textContent = JSON.stringify(res, null, 2);
      } catch (e) { kkToast(e.message, 'error'); }
    };

    pane.querySelector('#aiGenAdapterBtn').onclick = async () => {
      try {
        const res = await adminApi('/admin/connect/ai/generate-adapter', {
          method: 'POST',
          body: {
            websiteUrl: pane.querySelector('#aiDocUrl').value.trim(),
            merchantName: pane.querySelector('#aiDocName').value.trim(),
            targetRuntime: pane.querySelector('#aiRuntimeSelect').value,
            inferredAuthMethod: wizardState.aiDocResult?.inferredAuthMethod,
            endpoints: wizardState.aiDocResult?.recommendedEndpoints,
            isOwnInfrastructure: wizardState.discovery?.isOwnInfrastructure,
          },
        });
        wizardState.aiAdapterResult = res;
        pane.querySelector('#aiDocOut').textContent = `// File: ${res.fileName} (${res.aiProvider})\n// ${res.reviewRequiredNotice}\n\n${res.adapterCode}`;
        kkToast(`Generated ${res.fileName} for developer review!`);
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
        <h3>Approved SDK Deployment Workflow (@rasviyo/connect-sdk)</h3>
        <p class="muted">For our own authorized infrastructure: install once on a shared <strong>Multi-Tenant Backend</strong> (1 integration connects 100+ restaurants) or on independent Node.js, Next.js &amp; Laravel websites. <strong>No manual API secret setup required</strong> — Rasviyo auto-provisions 256-bit AES-256-GCM credentials during Step 3.</p>
        <h4>Node.js / Express / Next.js (Zero Manual Secret)</h4>
        <pre style="background:#1c1917;color:#f5f5f4;padding:14px;border-radius:8px;overflow:auto;font-size:12px">import { createRasviyoConnectHandler } from '@rasviyo/connect-sdk';

const connect = createRasviyoConnectHandler({
  merchantName: 'Royal Kitchen Hub',
  websiteUrl: 'https://order.royalkitchen.in',
  platformType: 'nextjs', // or 'node-express' | 'khana-khajana-hub'
  mode: 'MULTI_TENANT_HUB', // ONE centralized integration for all restaurants!
  authorizationGrantCode: process.env.RASVIYO_PAIRING_GRANT_CODE, // optional 1-time pairing code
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
        <p class="muted">Copy <code>packages/rasviyo-connect-sdk/adapters/laravel/RasviyoConnectController.php</code> into <code>app/Http/Controllers/RasviyoConnect/</code>. Credentials are automatically established via <code>POST /api/rasviyo-connect/authorize</code>.</p>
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
