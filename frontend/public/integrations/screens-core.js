/* ==================== PLATFORM INTEGRATIONS: SCREENS 1–10 (CORE, ONBOARDING, AUTH, CREDENTIALS, ENDPOINTS, WEBHOOKS) ==================== */
(function () {
  const { api, esc, money, statusBadge, cleanName, formatAuthBadge, formatModeBadge, toast, registerScreens } = window.KKIntegrations;

  const ALL_CAPS = [
    'RESTAURANT_SYNC',
    'MENU_SYNC',
    'FOOD_ITEM_SYNC',
    'PRICE_SYNC',
    'AVAILABILITY_SYNC',
    'LOCATION_SYNC',
    'ORDER_PLACEMENT',
    'ORDER_CANCELLATION',
    'PAYMENT_VERIFICATION',
    'REFUND_PROCESSING',
    'DELIVERY_TRACKING',
    'CUSTOMER_SUPPORT',
    'SETTLEMENT_RECONCILIATION',
    'EXTERNAL_CHECKOUT',
    'REFERRAL_REDIRECTION',
  ];

  const ALL_MODELS = [
    ['DIRECT', 'Model A — Direct Rasviyo'],
    ['INTEGRATED_EXTERNAL', 'Model B — Integrated External Orders'],
    ['RESTAURANT_WEBSITE', 'Model C — Restaurant Website / POS'],
    ['REFERRAL_EXTERNAL', 'Model D — Referral / External Checkout'],
    ['ONDC', 'Model E — ONDC Network'],
  ];

  const REQ = '<span class="req-star" aria-hidden="true">*</span>';

  const NP_FIELD_MAP = {
    name: 'npName',
    code: 'npCode',
    logo: 'npLogo',
    category: 'npCategory',
    organization: 'npOrg',
    ownerName: 'npOwner',
    websiteUrl: 'npWeb',
    supportEmail: 'npEmail',
    supportPhone: 'npPhone',
    adapterKey: 'npAdapter',
    authorizationStatus: 'npAuthStatus',
    apiBaseUrl: 'npBaseUrl',
    apiVersion: 'npVer',
    authMethod: 'npAuthMethod',
    clientId: 'npClientId',
    apiKey: 'npApiKey',
    timeoutMs: 'npTimeout',
    rateLimitPerMinute: 'npRate',
    description: 'npDesc',
    orderingModels: 'npModelsGroup',
    capabilities: 'npCapsGroup',
    cityIds: 'npCitiesGroup',
  };

  function clearFormErrors(container) {
    const scope = container || document;
    scope.querySelectorAll('.pi-field-error').forEach((node) => node.remove());
    scope.querySelectorAll('.pi-invalid').forEach((node) => node.classList.remove('pi-invalid'));
    scope.querySelectorAll('.pi-group-invalid').forEach((node) => node.classList.remove('pi-group-invalid'));
    scope.querySelectorAll('.form-error-summary').forEach((node) => node.classList.add('hidden'));
  }

  function setInlineFieldError(elementId, message) {
    const target = document.getElementById(elementId);
    if (!target) return null;
    const isGroup = target.dataset.fieldGroup === 'true';
    target.classList.add(isGroup ? 'pi-group-invalid' : 'pi-invalid');
    const host = isGroup ? target : target.parentElement;
    const existing = host.querySelector('.pi-field-error');
    if (existing) existing.remove();
    const note = document.createElement('div');
    note.className = 'pi-field-error';
    note.textContent = message;
    host.appendChild(note);
    return target;
  }

  function renderValidationSummary(summaryId, issues, requestId) {
    const summary = document.getElementById(summaryId);
    if (!summary) return;
    if (!issues.length) {
      summary.classList.add('hidden');
      return;
    }
    const reqNote = requestId ? ` <span class="muted">(Request ID: ${esc(requestId)})</span>` : '';
    summary.innerHTML = `<strong>Please fix ${issues.length} required field${issues.length === 1 ? '' : 's'} before continuing:</strong>${reqNote}<ul>${issues.map((i) => `<li>${esc(i.message)}</li>`).join('')}</ul>`;
    summary.classList.remove('hidden');
  }

  function platformFieldErrors(error) {
    const issues = error?.details?.issues || [];
    const labels = {
      code: 'Platform Code: use only letters, numbers, hyphens, or underscores (e.g. ZOMATO_IN).',
      supportEmail: 'Support Email: enter a valid email address (e.g. integrations@company.com).',
      supportPhone: 'Support Phone: enter a valid phone number (at least 6 characters).',
      websiteUrl: 'Website URL: enter a full public URL starting with https://.',
      apiBaseUrl: 'API Base URL: enter a full public HTTPS endpoint starting with https://.',
      name: 'Platform Name: must contain at least 2 characters.',
      logo: 'Logo Monogram: enter 1 to 4 characters (e.g. ZM, SW).',
      organization: 'Business Organization: must contain at least 2 characters.',
      ownerName: 'Integration Owner: must contain at least 2 characters.',
      apiVersion: 'API Version: enter a version string (e.g. v1).',
      clientId: 'Client ID is required for OAuth 2.0 Client Credentials.',
      apiKey: 'API Key / Client Secret is required for live external API authentication.',
      timeoutMs: 'Timeout must be between 1,000 ms and 60,000 ms.',
      rateLimitPerMinute: 'Rate Limit must be between 1 and 10,000 requests/min.',
      description: 'Description: enter a short description (at least 5 characters).',
      orderingModels: 'Supported Ordering Models: select at least one model.',
      capabilities: 'Integration Capabilities: select at least one capability.',
      cityIds: 'Initial City Coverage: select at least one city.',
    };
    return issues.map((issue) => {
      const key = Array.isArray(issue.path) ? issue.path[0] : issue.path;
      return {
        path: key,
        message: issue.message || labels[key] || 'Please check this field.',
      };
    });
  }

  function showPlatformFormErrors(error, fieldMap = NP_FIELD_MAP, summaryId = 'npFormErrors') {
    const issues = platformFieldErrors(error);
    clearFormErrors(document);
    renderValidationSummary(
      summaryId,
      issues.length ? issues : [{ message: error.message || 'Validation failed.' }],
      error?.requestId
    );
    let firstInvalid = null;
    issues.forEach(({ path, message }) => {
      const id = fieldMap[path] || (path ? `np${path.charAt(0).toUpperCase()}${path.slice(1)}` : '');
      const el = id ? setInlineFieldError(id, message) : null;
      if (el && !firstInvalid) firstInvalid = el;
    });
    if (firstInvalid) {
      firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (typeof firstInvalid.focus === 'function') firstInvalid.focus({ preventScroll: true });
    } else {
      const summary = document.getElementById(summaryId);
      if (summary) summary.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  registerScreens({
    // SCREEN 1: INTEGRATION DASHBOARD
    async dashboard(el, ctx) {
      const dash = await api('/admin/integrations/dashboard');
      const m = dash.metrics;
      el.innerHTML = `
        <div class="kpi-grid pi-kpi-grid">
          <div class="kpi"><span>Total Platforms</span><strong>${m.totalConnectedPlatforms}</strong></div>
          <div class="kpi"><span>Active Platforms</span><strong>${m.activePlatforms}</strong></div>
          <div class="kpi"><span>Inactive</span><strong>${m.inactivePlatforms}</strong></div>
          <div class="kpi"><span>Needs Attention</span><strong>${m.platformsRequiringAttention}</strong></div>
          <div class="kpi"><span>Connected Restaurants</span><strong>${m.totalConnectedRestaurants}</strong></div>
          <div class="kpi"><span>Restaurant Branches</span><strong>${m.totalRestaurantBranches}</strong></div>
          <div class="kpi"><span>Synced Food Items</span><strong>${m.totalSynchronizedFoodItems}</strong></div>
          <div class="kpi"><span>Supported Countries</span><strong>${m.totalSupportedCountries}</strong></div>
          <div class="kpi"><span>Active States</span><strong>${m.totalSupportedStates}</strong></div>
          <div class="kpi"><span>Active Cities</span><strong>${m.totalSupportedCities}</strong></div>
          <div class="kpi"><span>Serviceable PINs</span><strong>${m.totalServiceablePinCodes}</strong></div>
          <div class="kpi"><span>Today's Synced Orders</span><strong>${m.todaysSynchronizedOrders}</strong></div>
          <div class="kpi"><span>Successful API Reqs</span><strong>${m.successfulApiRequests}</strong></div>
          <div class="kpi"><span>Failed API Reqs</span><strong>${m.failedApiRequests}</strong></div>
          <div class="kpi"><span>Pending Sync Jobs</span><strong>${m.pendingSyncJobs}</strong></div>
          <div class="kpi"><span>Marketplace GMV</span><strong>${money(m.totalMarketplaceOrderValueMinor)}</strong></div>
          <div class="kpi"><span>Commission Revenue</span><strong>${money(m.platformCommissionRevenueMinor)}</strong></div>
          <div class="kpi"><span>Last Sync Time</span><strong style="font-size:13px">${m.lastSynchronizationTime ? new Date(m.lastSynchronizationTime).toLocaleTimeString() : '—'}</strong></div>
        </div>

        <div class="card card-pad" style="margin-top:16px">
          <div class="row" style="margin-bottom:12px">
            <h3 style="margin:0">Real-Time Integration Status Breakdown</h3>
            <div class="chips">
              ${Object.entries(dash.statusCounts)
                .map(([k, v]) => `${statusBadge(k)} <strong style="margin-right:8px">${v}</strong>`)
                .join('')}
            </div>
          </div>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead>
                <tr><th>Platform</th><th>Mode</th><th>Authorization</th><th>Status</th><th>Success Rate</th><th>Avg Latency</th><th>Circuit</th><th>Actions</th></tr>
              </thead>
              <tbody>
                ${dash.healthSummary
                  .map(
                    (h) => `
                  <tr>
                    <td><strong>${esc(cleanName(h.name))}</strong><div class="muted" style="font-size:11px">${esc(h.code)}</div></td>
                    <td>${formatModeBadge(h.isSandbox)}</td>
                    <td>${formatAuthBadge(h.authorizationStatus)}</td>
                    <td>${statusBadge(h.status)}</td>
                    <td><strong>${h.successRatePct}%</strong></td>
                    <td>${h.avgLatencyMs} ms</td>
                    <td><span class="badge ${h.circuitBreakerState === 'CLOSED' ? 'success' : 'danger'}">${esc(h.circuitBreakerState)}</span></td>
                    <td class="pi-actions-cell">
                      <button class="btn secondary sm open-ov" data-id="${h.id}">Overview</button>
                      <button class="btn sm open-test" data-id="${h.id}">Test</button>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      el.querySelectorAll('.open-ov').forEach((b) => (b.onclick = () => ctx.navigate('platform-overview', { platformId: b.dataset.id })));
      el.querySelectorAll('.open-test').forEach((b) => (b.onclick = () => ctx.navigate('testing-console', { platformId: b.dataset.id })));
    },

    // SCREEN 2: CONNECTED PLATFORMS
    async connected(el, ctx) {
      el.innerHTML = `
        <div class="grid">
          ${ctx.platforms
            .map(
              (p) => `
            <div class="card card-pad">
              <div class="row">
                <div>
                  <strong>${esc(cleanName(p.name))}</strong>
                  <div class="muted" style="font-size:12px">${esc(p.code)} · ${esc(p.category)}</div>
                </div>
                ${statusBadge(p.status)}
              </div>
              <p class="muted" style="margin:8px 0">${esc(p.description)}</p>
              <div class="chips" style="margin-bottom:10px">
                ${formatModeBadge(p.isSandbox)}
                ${formatAuthBadge(p.authorizationStatus)}
                ${p.orderingModels.map((om) => `<span class="badge info">${esc(om)}</span>`).join('')}
              </div>
              <p class="muted" style="font-size:12px">Cities covered: <strong>${p.locationMapping?.cityIds?.length ?? 0}</strong> · Capabilities: <strong>${p.capabilities.length}</strong></p>
              <div class="row" style="margin-top:12px;gap:6px;flex-wrap:wrap">
                <button class="btn sm p-ov" data-id="${p.id}">Details</button>
                <button class="btn secondary sm p-ed" data-id="${p.id}">Edit</button>
                <button class="btn secondary sm p-sync" data-id="${p.id}">Sync Now</button>
              </div>
            </div>`
            )
            .join('')}
        </div>
      `;
      el.querySelectorAll('.p-ov').forEach((b) => (b.onclick = () => ctx.navigate('platform-overview', { platformId: b.dataset.id })));
      el.querySelectorAll('.p-ed').forEach((b) => (b.onclick = () => ctx.navigate('edit-platform', { platformId: b.dataset.id })));
      el.querySelectorAll('.p-sync').forEach((b) => {
        b.onclick = async () => {
          try {
            const job = await api('/admin/integrations/sync/trigger', { method: 'POST', body: { platformId: b.dataset.id, syncType: 'INCREMENTAL' } });
            toast(`Sync ${job.state}: ${job.summary}`);
            ctx.reload();
          } catch (e) {
            toast(e.message);
          }
        };
      });
    },

    // SCREEN 3: AVAILABLE INTEGRATIONS
    async available(el, ctx) {
      const [data, geo] = await Promise.all([
        api('/admin/integrations/available'),
        api('/admin/geo/hierarchy'),
      ]);
      const allCityIds = (geo.cities || []).slice(0, 12).map((c) => c.id);

      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <div class="row">
            <div>
              <h3 style="margin:0">Production Partner Integrations</h3>
              <p class="muted" style="margin:4px 0 0">
                Click <strong>Connect &amp; Sync Products</strong> to connect a platform immediately and synchronize all restaurants, menus, prices, and availability into Rasviyo.
              </p>
            </div>
          </div>
        </div>
        <div class="grid">
          ${data.templates
            .map((t, idx) => {
              const existing = ctx.platforms.find(
                (p) => p.code.toUpperCase().startsWith(t.code.toUpperCase()) || cleanName(p.name).toLowerCase() === cleanName(t.name).toLowerCase()
              );
              return `
            <div class="card card-pad">
              <div class="row">
                <div style="display:flex;align-items:center;gap:10px">
                  <div class="logo-mark" style="width:38px;height:38px;font-size:13px">${esc(t.logo)}</div>
                  <div>
                    <strong>${esc(cleanName(t.name))}</strong>
                    <div class="muted" style="font-size:11.5px">${esc(t.code)} · ${esc(t.category)}</div>
                  </div>
                </div>
                ${existing ? statusBadge(existing.status) : '<span class="badge success">Ready to Connect</span>'}
              </div>
              <p class="muted" style="margin:10px 0">${esc(t.description)}</p>
              <div class="chips" style="margin:8px 0">
                ${t.supportedOrderingModels.map((m) => `<span class="badge info">${esc(m)}</span>`).join('')}
                <span class="badge neutral">${t.defaultCapabilities.length} capabilities</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
                ${
                  existing
                    ? `<button class="btn sm sync-existing" data-id="${existing.id}">Sync Live Products</button>
                       <button class="btn secondary sm manage-existing" data-id="${existing.id}">Manage</button>`
                    : t.adapterKey === 'direct_rasviyo'
                      ? `<button class="btn sm connect-now" data-idx="${idx}">Connect &amp; Sync Live</button>
                         <button class="btn secondary sm use-tpl" data-idx="${idx}">Configure</button>`
                      : `<button class="btn sm use-tpl" data-idx="${idx}">Connect Live API</button>`
                }
              </div>
            </div>`;
            })
            .join('')}
        </div>
      `;

      el.querySelectorAll('.connect-now').forEach((b) => {
        b.onclick = async () => {
          const tpl = data.templates[Number(b.dataset.idx)];
          b.disabled = true;
          b.textContent = 'Connecting & Syncing...';
          try {
            const baseDomain = (tpl.defaultBaseUrl || 'https://api.rasviyo.in/v1').replace(/\/api.*|\/v\d+.*/, '');
            const created = await api('/admin/integrations/platforms', {
              method: 'POST',
              body: {
                name: cleanName(tpl.name),
                code: tpl.code,
                logo: tpl.logo || 'PL',
                category: tpl.category,
                organization: `${cleanName(tpl.name)} Commerce`,
                ownerName: 'Super Admin Team',
                websiteUrl: /^https:\/\//i.test(baseDomain) ? baseDomain : 'https://rasviyo.in',
                supportEmail: `integrations@${tpl.code.toLowerCase().replace(/[^a-z0-9]/g, '')}.in`,
                supportPhone: '+91-1800-555-0199',
                adapterKey: tpl.adapterKey,
                authorizationStatus: 'AUTHORIZED',
                isSandbox: false,
                apiBaseUrl: tpl.defaultBaseUrl || 'https://api.rasviyo.in/v1',
                apiVersion: 'v1',
                authMethod: 'API_KEY',
                timeoutMs: 8000,
                rateLimitPerMinute: 120,
                description: tpl.description,
                orderingModels: tpl.supportedOrderingModels,
                capabilities: tpl.defaultCapabilities,
                cityIds: allCityIds.length ? allCityIds : ['city_gwalior'],
                pinCodes: ['474011'],
              },
            });
            const job = await api('/admin/integrations/sync/trigger', {
              method: 'POST',
              body: { platformId: created.id, syncType: 'FULL' },
            });
            toast(`Connected ${created.name} · ${job.summary || 'Full product sync completed'}`);
            ctx.navigate('platform-overview', { platformId: created.id, template: null });
          } catch (e) {
            toast(e.message || 'Connection failed');
            b.disabled = false;
            b.textContent = 'Connect & Sync Products';
          }
        };
      });

      el.querySelectorAll('.sync-existing').forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          b.textContent = 'Syncing Products...';
          try {
            const job = await api('/admin/integrations/sync/trigger', {
              method: 'POST',
              body: { platformId: b.dataset.id, syncType: 'FULL' },
            });
            toast(`Sync ${job.state}: ${job.summary}`);
            ctx.reload();
          } catch (e) {
            toast(e.message);
            b.disabled = false;
            b.textContent = 'Sync All Products';
          }
        };
      });

      el.querySelectorAll('.manage-existing').forEach((b) => {
        b.onclick = () => ctx.navigate('platform-overview', { platformId: b.dataset.id });
      });

      el.querySelectorAll('.use-tpl').forEach((b) => {
        b.onclick = () => ctx.navigate('add-platform', { template: data.templates[Number(b.dataset.idx)] });
      });
    },

    // SCREEN 4: ADD NEW PLATFORM
    async 'add-platform'(el, ctx) {
      const tpl = ctx.prefillTemplate;
      const geo = await api('/admin/geo/hierarchy');
      const avail = await api('/admin/integrations/available');
      const defaultAdapter = tpl?.adapterKey || avail.adapters.find((a) => a.adapterKey === 'custom_rest_adapter')?.adapterKey || avail.adapters[0]?.adapterKey || 'direct_rasviyo';
      const defaultAuth = defaultAdapter === 'direct_rasviyo' ? 'NONE' : 'API_KEY';

      el.innerHTML = `
        <div class="card card-pad">
          <div class="pi-form-header">
            <div>
              <h3 style="margin:0">Register New Integration Platform</h3>
              <p class="muted" style="margin:4px 0 0">
                Credentials are encrypted with AES-256-GCM in the backend vault. Public HTTPS endpoints only (SSRF guard active).
              </p>
            </div>
            <div class="muted" style="font-size:12px;font-weight:700">${REQ} Required fields</div>
          </div>

          <div id="npFormErrors" class="form-error-summary hidden" role="alert"></div>

          <!-- SECTION 1: PLATFORM IDENTITY -->
          <div class="pi-form-section">
            <div class="pi-section-head">
              <span class="pi-step-num">1</span>
              <div>
                <h4>Platform Identity &amp; Ownership</h4>
                <p>Basic partner details used across Super Admin, catalogs, and order routing.</p>
              </div>
            </div>
            <div class="pi-form-grid">
              <div class="field">
                <label for="npName">Platform Name ${REQ}</label>
                <input id="npName" required value="${esc(tpl?.name || '')}" placeholder="e.g. Restron / UrbanPiper / Zomato Partner" />
              </div>
              <div class="field">
                <label for="npCode">Platform Code ${REQ}</label>
                <input id="npCode" required value="${esc(tpl?.code || '')}" placeholder="e.g. RESTRON_IN" pattern="[A-Za-z0-9_-]+" />
                <small class="field-help">Auto-generated from name. Uppercase letters, numbers, hyphens, or underscores.</small>
              </div>
              <div class="field">
                <label for="npLogo">Logo Monogram ${REQ}</label>
                <input id="npLogo" required value="${esc(tpl?.logo || '')}" placeholder="e.g. RS" maxlength="4" />
              </div>
              <div class="field">
                <label for="npCategory">Platform Category ${REQ}</label>
                <select id="npCategory">
                  ${['AGGREGATOR_MARKETPLACE','ONDC_NETWORK','RESTAURANT_WEBSITE','RESTAURANT_CHAIN','CLOUD_KITCHEN','INDEPENDENT_DELIVERY_APP','POS_SYSTEM','ERP_SYSTEM','HOTEL_RESTAURANT','QR_ORDERING','CUSTOM_API']
                    .map((c) => `<option value="${c}" ${tpl?.category === c ? 'selected' : ''}>${c}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="field">
                <label for="npOrg">Business Organization ${REQ}</label>
                <input id="npOrg" required value="${esc(tpl ? cleanName(tpl.name) + ' Commerce Pvt Ltd' : '')}" placeholder="e.g. Restron Hospitality Pvt Ltd" />
              </div>
              <div class="field">
                <label for="npOwner">Integration Owner ${REQ}</label>
                <input id="npOwner" required value="Super Admin Team" placeholder="e.g. Super Admin Team" />
              </div>
            </div>
            <div class="field" style="margin-bottom:0">
              <label for="npDesc">Description ${REQ}</label>
              <textarea id="npDesc" rows="2" placeholder="Describe what restaurants, menus, and orders this integration syncs...">${esc(tpl?.description || '')}</textarea>
            </div>
          </div>

          <!-- SECTION 2: CONTACT & DOMAIN -->
          <div class="pi-form-section">
            <div class="pi-section-head">
              <span class="pi-step-num">2</span>
              <div>
                <h4>Website &amp; Support Contact</h4>
                <p>Verified public website and technical support contact for partner escalations.</p>
              </div>
            </div>
            <div class="pi-form-grid" style="margin-bottom:0">
              <div class="field">
                <label for="npWeb">Website URL (HTTPS) ${REQ}</label>
                <input id="npWeb" required type="url" value="${esc(tpl?.defaultBaseUrl ? tpl.defaultBaseUrl.replace(/\/api.*|\/v\d+.*/, '') : 'https://rasviyo.in')}" placeholder="https://partner-portal.com" />
                <small class="field-help">Must start with https://</small>
              </div>
              <div class="field">
                <label for="npEmail">Support Email ${REQ}</label>
                <input id="npEmail" required type="email" value="${esc(tpl ? 'integrations@' + tpl.code.toLowerCase().replace(/[^a-z0-9]/g, '') + '.in' : 'integrations@rasviyo.in')}" placeholder="integrations@company.com" />
              </div>
              <div class="field">
                <label for="npPhone">Support Phone ${REQ}</label>
                <input id="npPhone" required type="tel" value="+91-1800-555-0199" placeholder="+91-1800-555-0199" />
              </div>
            </div>
          </div>

          <!-- SECTION 3: LIVE API CONNECTION & CREDENTIALS -->
          <div class="pi-form-section">
            <div class="pi-section-head">
              <span class="pi-step-num">3</span>
              <div>
                <h4>Live API Endpoint &amp; Authentication</h4>
                <p>Enter your partner API URL and credentials. Rasviyo will immediately connect and run a full product sync.</p>
              </div>
            </div>
            <div class="pi-form-grid" style="margin-bottom:0">
              <div class="field">
                <label for="npAdapter">Integration Adapter ${REQ}</label>
                <select id="npAdapter">
                  ${avail.adapters.map((a) => `<option value="${a.adapterKey}" ${defaultAdapter === a.adapterKey ? 'selected' : ''}>${esc(a.displayName)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="npAuthStatus">Authorization Status ${REQ}</label>
                <select id="npAuthStatus">
                  <option value="AUTHORIZED" selected>AUTHORIZED (Live Production)</option>
                  <option value="PENDING_AUTHORIZATION">PENDING_AUTHORIZATION</option>
                  <option value="SANDBOX_DEMO">Partner Staging</option>
                </select>
              </div>
              <div class="field">
                <label for="npBaseUrl">API Base URL (HTTPS only) ${REQ}</label>
                <input id="npBaseUrl" required type="url" value="${esc(tpl?.defaultBaseUrl || '')}" placeholder="https://api.partner.com/v1" />
                <small class="field-help">Public HTTPS endpoint only (e.g. https://restron.mytiny.us/api/v1).</small>
              </div>
              <div class="field">
                <label for="npVer">API Version ${REQ}</label>
                <input id="npVer" required value="v1" placeholder="v1" />
              </div>
              <div class="field">
                <label for="npAuthMethod">Authentication Method ${REQ}</label>
                <select id="npAuthMethod">
                  <option value="API_KEY" ${defaultAuth === 'API_KEY' ? 'selected' : ''}>API Key (X-API-Key)</option>
                  <option value="OAUTH2_CLIENT_CREDENTIALS" ${defaultAuth === 'OAUTH2_CLIENT_CREDENTIALS' ? 'selected' : ''}>OAuth 2.0 Client Credentials</option>
                  <option value="BEARER_TOKEN" ${defaultAuth === 'BEARER_TOKEN' ? 'selected' : ''}>Bearer Token</option>
                  <option value="HMAC_SIGNED" ${defaultAuth === 'HMAC_SIGNED' ? 'selected' : ''}>HMAC-SHA256 Signed</option>
                  <option value="NONE" ${defaultAuth === 'NONE' ? 'selected' : ''}>None (Internal / Public Feed)</option>
                </select>
              </div>
              <div class="field">
                <label for="npClientId" id="npClientIdLabel">Client ID</label>
                <input id="npClientId" placeholder="client_id_..." />
              </div>
              <div class="field">
                <label for="npApiKey" id="npApiKeyLabel">API Key / Client Secret ${defaultAuth !== 'NONE' ? REQ : ''}</label>
                <input id="npApiKey" type="password" placeholder="Encrypted in AES-256-GCM vault" />
                <small class="field-help">Stored encrypted on the server; never shown in plaintext.</small>
              </div>
              <div class="field">
                <label for="npTimeout">Timeout (ms) ${REQ}</label>
                <input id="npTimeout" required type="number" min="1000" max="60000" value="8000" />
              </div>
              <div class="field">
                <label for="npRate">Rate Limit (req/min) ${REQ}</label>
                <input id="npRate" required type="number" min="1" max="10000" value="120" />
              </div>
            </div>
          </div>

          <!-- SECTION 4: ORDERING MODELS, CAPABILITIES & COVERAGE -->
          <div class="pi-form-section">
            <div class="pi-section-head">
              <span class="pi-step-num">4</span>
              <div>
                <h4>Ordering Models, Capabilities &amp; City Coverage</h4>
                <p>Select how orders route and which cities receive synced restaurants &amp; products.</p>
              </div>
            </div>

            <div class="field" id="npModelsGroup" data-field-group="true">
              <div class="pi-chip-toolbar">
                <label style="margin:0">Supported Ordering Models ${REQ}</label>
              </div>
              <div class="chips">
                ${ALL_MODELS.map(
                  ([k, label]) =>
                    `<label class="pi-check"><input type="checkbox" class="np-model" value="${k}" ${(tpl?.supportedOrderingModels || ['RESTAURANT_WEBSITE']).includes(k) ? 'checked' : ''} /> ${esc(label)}</label>`
                ).join('')}
              </div>
            </div>

            <div class="field" id="npCapsGroup" data-field-group="true">
              <div class="pi-chip-toolbar">
                <label style="margin:0">Integration Capabilities (15 Standard Capabilities) ${REQ}</label>
                <div class="pi-chip-actions">
                  <button type="button" id="npCapsAll">Select All</button>
                  <button type="button" id="npCapsClear">Clear</button>
                </div>
              </div>
              <div class="chips">
                ${ALL_CAPS.map(
                  (cap) =>
                    `<label class="pi-check"><input type="checkbox" class="np-cap" value="${cap}" ${(tpl?.defaultCapabilities || ['RESTAURANT_SYNC', 'MENU_SYNC', 'FOOD_ITEM_SYNC', 'PRICE_SYNC', 'AVAILABILITY_SYNC', 'ORDER_PLACEMENT']).includes(cap) ? 'checked' : ''} /> ${cap}</label>`
                ).join('')}
              </div>
            </div>

            <div class="field" id="npCitiesGroup" data-field-group="true" style="margin-bottom:0">
              <div class="pi-chip-toolbar">
                <label style="margin:0">Initial City Coverage ${REQ}</label>
                <div class="pi-chip-actions">
                  <button type="button" id="npCitiesAll">Select All</button>
                  <button type="button" id="npCitiesClear">Clear</button>
                </div>
              </div>
              <div class="chips">
                ${geo.cities
                  .slice(0, 12)
                  .map(
                    (c) =>
                      `<label class="pi-check"><input type="checkbox" class="np-city" value="${c.id}" ${c.id === 'city_gwalior' ? 'checked' : ''} /> ${esc(c.name)}</label>`
                  )
                  .join('')}
              </div>
            </div>
          </div>

          <div class="pi-sticky-actions">
            <div class="muted" id="npStatusHint" style="font-size:12.5px">
              Registering will save your encrypted credentials and immediately run a <strong>FULL Live Sync</strong>.
            </div>
            <div style="display:flex;gap:10px;align-items:center">
              <button type="button" class="btn secondary" id="npCancelBtn">Back to Available</button>
              <button type="button" class="btn" id="saveNewPlatformBtn">Register &amp; Start Live Sync</button>
            </div>
          </div>
        </div>
      `;

      // Auto-generate code & monogram from Platform Name if user hasn't manually edited them
      let codeTouched = Boolean(tpl?.code);
      let logoTouched = Boolean(tpl?.logo);
      const nameInput = document.getElementById('npName');
      const codeInput = document.getElementById('npCode');
      const logoInput = document.getElementById('npLogo');
      const adapterSelect = document.getElementById('npAdapter');
      const authSelect = document.getElementById('npAuthMethod');

      function updateCredentialLabels() {
        const isDirect = adapterSelect.value === 'direct_rasviyo';
        const method = authSelect.value;
        const needClientId = !isDirect && method === 'OAUTH2_CLIENT_CREDENTIALS';
        const needSecret = !isDirect && method !== 'NONE';
        document.getElementById('npClientIdLabel').innerHTML = needClientId ? `Client ID ${REQ}` : 'Client ID';
        document.getElementById('npApiKeyLabel').innerHTML = needSecret
          ? `API Key / Client Secret ${REQ}`
          : 'API Key / Client Secret (Optional)';
      }
      updateCredentialLabels();
      adapterSelect.onchange = updateCredentialLabels;
      authSelect.onchange = updateCredentialLabels;

      codeInput.oninput = () => {
        codeTouched = true;
      };
      logoInput.oninput = () => {
        logoTouched = true;
      };
      nameInput.oninput = () => {
        const val = nameInput.value.trim();
        if (!codeTouched) {
          codeInput.value = val.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24);
        }
        if (!logoTouched) {
          const initials = val
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0].toUpperCase())
            .join('');
          logoInput.value = initials || val.slice(0, 2).toUpperCase();
        }
      };

      // Quick Select All / Clear toggles
      document.getElementById('npCapsAll').onclick = () => el.querySelectorAll('.np-cap').forEach((c) => (c.checked = true));
      document.getElementById('npCapsClear').onclick = () => el.querySelectorAll('.np-cap').forEach((c) => (c.checked = false));
      document.getElementById('npCitiesAll').onclick = () => el.querySelectorAll('.np-city').forEach((c) => (c.checked = true));
      document.getElementById('npCitiesClear').onclick = () => el.querySelectorAll('.np-city').forEach((c) => (c.checked = false));
      document.getElementById('npCancelBtn').onclick = () => ctx.navigate('available');

      // Clear inline error as soon as user edits a field
      el.querySelectorAll('input, select, textarea').forEach((ctrl) => {
        const clearSelf = () => {
          ctrl.classList.remove('pi-invalid');
          const err = ctrl.parentElement?.querySelector('.pi-field-error');
          if (err) err.remove();
          const group = ctrl.closest('[data-field-group="true"]');
          if (group) {
            group.classList.remove('pi-group-invalid');
            const gErr = group.querySelector('.pi-field-error');
            if (gErr) gErr.remove();
          }
        };
        ctrl.addEventListener('input', clearSelf);
        ctrl.addEventListener('change', clearSelf);
      });

      document.getElementById('saveNewPlatformBtn').onclick = async () => {
        const btn = document.getElementById('saveNewPlatformBtn');
        const hint = document.getElementById('npStatusHint');
        try {
          clearFormErrors(el);
          const name = nameInput.value.trim();
          const code = codeInput.value.trim().toUpperCase().replace(/\s+/g, '_');
          codeInput.value = code;
          const logo = logoInput.value.trim().toUpperCase();
          logoInput.value = logo;
          const organization = document.getElementById('npOrg').value.trim();
          const ownerName = document.getElementById('npOwner').value.trim();
          const description = document.getElementById('npDesc').value.trim();
          const websiteUrl = document.getElementById('npWeb').value.trim();
          const apiBaseUrl = document.getElementById('npBaseUrl').value.trim();
          const apiVersion = document.getElementById('npVer').value.trim();
          const supportEmail = document.getElementById('npEmail').value.trim();
          const supportPhone = document.getElementById('npPhone').value.trim();
          const adapterKey = adapterSelect.value;
          const authMethod = authSelect.value;
          const clientId = document.getElementById('npClientId').value.trim();
          const apiKey = document.getElementById('npApiKey').value.trim();
          const timeoutMs = Number(document.getElementById('npTimeout').value);
          const rateLimitPerMinute = Number(document.getElementById('npRate').value);
          const orderingModels = [...document.querySelectorAll('.np-model:checked')].map((i) => i.value);
          const capabilities = [...document.querySelectorAll('.np-cap:checked')].map((i) => i.value);
          const cityIds = [...document.querySelectorAll('.np-city:checked')].map((i) => i.value);

          const clientErrors = [];
          if (name.length < 2) clientErrors.push({ path: 'name', message: 'Platform Name is required (at least 2 characters).' });
          if (!code || !/^[A-Z0-9_-]{2,32}$/.test(code)) {
            clientErrors.push({ path: 'code', message: 'Platform Code is required (2–32 chars: letters, numbers, hyphens, underscores).' });
          }
          if (!logo || logo.length > 4) clientErrors.push({ path: 'logo', message: 'Logo Monogram is required (1–4 characters).' });
          if (organization.length < 2) clientErrors.push({ path: 'organization', message: 'Business Organization is required (at least 2 characters).' });
          if (ownerName.length < 2) clientErrors.push({ path: 'ownerName', message: 'Integration Owner is required (at least 2 characters).' });
          if (description.length < 5) clientErrors.push({ path: 'description', message: 'Description is required (at least 5 characters).' });
          if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(websiteUrl)) {
            clientErrors.push({ path: 'websiteUrl', message: 'Website URL must be a valid public URL starting with https://.' });
          }
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) {
            clientErrors.push({ path: 'supportEmail', message: 'Enter a valid Support Email address (e.g. integrations@company.com).' });
          }
          if (supportPhone.length < 6) {
            clientErrors.push({ path: 'supportPhone', message: 'Support Phone is required (at least 6 characters).' });
          }
          if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(apiBaseUrl)) {
            clientErrors.push({ path: 'apiBaseUrl', message: 'API Base URL is required and must start with https://.' });
          }
          if (!apiVersion) clientErrors.push({ path: 'apiVersion', message: 'API Version is required (e.g. v1).' });
          if (adapterKey !== 'direct_rasviyo' && authMethod === 'OAUTH2_CLIENT_CREDENTIALS' && !clientId) {
            clientErrors.push({ path: 'clientId', message: 'Client ID is required for OAuth 2.0 Client Credentials.' });
          }
          if (adapterKey !== 'direct_rasviyo' && authMethod !== 'NONE' && !apiKey) {
            clientErrors.push({ path: 'apiKey', message: 'API Key / Client Secret is required to authenticate live API calls.' });
          }
          if (!Number.isFinite(timeoutMs) || timeoutMs < 1000 || timeoutMs > 60000) {
            clientErrors.push({ path: 'timeoutMs', message: 'Timeout must be between 1,000 and 60,000 ms.' });
          }
          if (!Number.isFinite(rateLimitPerMinute) || rateLimitPerMinute < 1 || rateLimitPerMinute > 10000) {
            clientErrors.push({ path: 'rateLimitPerMinute', message: 'Rate Limit must be between 1 and 10,000 requests/min.' });
          }
          if (!orderingModels.length) clientErrors.push({ path: 'orderingModels', message: 'Select at least one Supported Ordering Model.' });
          if (!capabilities.length) clientErrors.push({ path: 'capabilities', message: 'Select at least one Integration Capability.' });
          if (!cityIds.length) clientErrors.push({ path: 'cityIds', message: 'Select at least one city under Initial City Coverage.' });

          if (clientErrors.length) {
            showPlatformFormErrors({ details: { issues: clientErrors }, message: 'Please review the highlighted fields.' });
            return;
          }

          btn.disabled = true;
          btn.textContent = 'Registering & Syncing Live...';
          hint.innerHTML = 'Saving encrypted credentials and connecting to live API...';

          const created = await api('/admin/integrations/platforms', {
            method: 'POST',
            body: {
              name,
              code,
              logo,
              category: document.getElementById('npCategory').value,
              organization,
              ownerName,
              websiteUrl,
              supportEmail,
              supportPhone,
              adapterKey,
              authorizationStatus: document.getElementById('npAuthStatus').value,
              isSandbox: document.getElementById('npAuthStatus').value !== 'AUTHORIZED',
              apiBaseUrl,
              apiVersion,
              authMethod,
              clientId: clientId || undefined,
              apiKey: apiKey || undefined,
              timeoutMs,
              rateLimitPerMinute,
              description,
              orderingModels,
              capabilities,
              cityIds,
              pinCodes: ['474011'],
            },
          });

          hint.innerHTML = `Platform <strong>${esc(created.name)}</strong> registered. Running FULL product sync...`;
          const job = await api('/admin/integrations/sync/trigger', {
            method: 'POST',
            body: { platformId: created.id, syncType: 'FULL' },
          }).catch((syncErr) => ({ state: 'FAILED', summary: syncErr.message }));

          toast(
            job?.state === 'COMPLETED'
              ? `Connected ${created.name} · ${job.summary}`
              : `Registered ${created.name} · Sync ${job?.state || 'notice'}: ${job?.summary || 'Check API endpoint & credentials'}`
          );
          ctx.navigate('platform-overview', { platformId: created.id, template: null });
        } catch (e) {
          btn.disabled = false;
          btn.textContent = 'Register & Start Live Sync';
          hint.innerHTML = 'Fix any highlighted issues and try again.';
          if (e.code === 'INVALID_PLATFORM_CONFIG' || e.details?.issues) showPlatformFormErrors(e);
          else {
            renderValidationSummary('npFormErrors', [{ message: e.message || 'Could not register platform.' }], e.requestId);
            toast(e.message);
          }
        }
      };
    },

    // SCREEN 5: EDIT PLATFORM
    async 'edit-platform'(el, ctx) {
      const detail = await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}`);
      const p = detail.platform;
      el.innerHTML = `
        <div class="card card-pad">
          <div class="pi-form-header">
            <div>
              <h3 style="margin:0">Edit Platform — ${esc(p.name)}</h3>
              <p class="muted" style="margin:4px 0 0">Update business identity, support contact, or sync schedule.</p>
            </div>
            <div class="muted" style="font-size:12px;font-weight:700">${REQ} Required fields</div>
          </div>
          <div id="epFormErrors" class="form-error-summary hidden" role="alert"></div>
          <div class="pi-form-grid">
            <div class="field"><label for="epName">Platform Name ${REQ}</label><input id="epName" required value="${esc(p.name)}" /></div>
            <div class="field"><label for="epOrg">Organization ${REQ}</label><input id="epOrg" required value="${esc(p.organization)}" /></div>
            <div class="field"><label for="epOwner">Integration Owner ${REQ}</label><input id="epOwner" required value="${esc(p.ownerName)}" /></div>
            <div class="field"><label for="epWeb">Website URL (HTTPS) ${REQ}</label><input id="epWeb" required type="url" value="${esc(p.websiteUrl)}" /></div>
            <div class="field"><label for="epEmail">Support Email ${REQ}</label><input id="epEmail" required type="email" value="${esc(p.supportEmail)}" /></div>
            <div class="field"><label for="epPhone">Support Phone ${REQ}</label><input id="epPhone" required type="tel" value="${esc(p.supportPhone)}" /></div>
            <div class="field"><label for="epSched">Sync Schedule (minutes) ${REQ}</label><input id="epSched" required type="number" min="1" max="1440" value="${p.syncScheduleMinutes}" /></div>
            <div class="field">
              <label for="epAuthStatus">Authorization Status ${REQ}</label>
              <select id="epAuthStatus">
                ${['AUTHORIZED', 'SANDBOX_DEMO', 'PENDING_AUTHORIZATION', 'REVOKED']
                  .map((s) => `<option value="${s}" ${p.authorizationStatus === s ? 'selected' : ''}>${s}</option>`)
                  .join('')}
              </select>
            </div>
          </div>
          <div class="field"><label for="epDesc">Description ${REQ}</label><textarea id="epDesc" rows="2">${esc(p.description)}</textarea></div>
          <button class="btn" id="saveEditBtn">Save Platform Details</button>
        </div>
      `;
      document.getElementById('saveEditBtn').onclick = async () => {
        clearFormErrors(el);
        const name = document.getElementById('epName').value.trim();
        const organization = document.getElementById('epOrg').value.trim();
        const ownerName = document.getElementById('epOwner').value.trim();
        const websiteUrl = document.getElementById('epWeb').value.trim();
        const supportEmail = document.getElementById('epEmail').value.trim();
        const supportPhone = document.getElementById('epPhone').value.trim();
        const syncScheduleMinutes = Number(document.getElementById('epSched').value);
        const description = document.getElementById('epDesc').value.trim();
        const issues = [];
        if (name.length < 2) issues.push({ path: 'epName', message: 'Platform Name must be at least 2 characters.' });
        if (organization.length < 2) issues.push({ path: 'epOrg', message: 'Organization must be at least 2 characters.' });
        if (ownerName.length < 2) issues.push({ path: 'epOwner', message: 'Integration Owner must be at least 2 characters.' });
        if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(websiteUrl)) issues.push({ path: 'epWeb', message: 'Website URL must start with https://.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) issues.push({ path: 'epEmail', message: 'Enter a valid Support Email.' });
        if (supportPhone.length < 6) issues.push({ path: 'epPhone', message: 'Support Phone must be at least 6 characters.' });
        if (!Number.isFinite(syncScheduleMinutes) || syncScheduleMinutes < 1 || syncScheduleMinutes > 1440) {
          issues.push({ path: 'epSched', message: 'Sync Schedule must be between 1 and 1440 minutes.' });
        }
        if (description.length < 5) issues.push({ path: 'epDesc', message: 'Description must be at least 5 characters.' });
        if (issues.length) {
          renderValidationSummary('epFormErrors', issues);
          issues.forEach((i) => setInlineFieldError(i.path, i.message));
          return;
        }
        try {
          await api(`/admin/integrations/platforms/${p.id}`, {
            method: 'PATCH',
            body: {
              name,
              organization,
              ownerName,
              websiteUrl,
              supportEmail,
              supportPhone,
              syncScheduleMinutes,
              authorizationStatus: document.getElementById('epAuthStatus').value,
              description,
            },
          });
          toast('Platform updated');
          ctx.reload();
        } catch (e) {
          renderValidationSummary('epFormErrors', [{ message: e.message }], e.requestId);
          toast(e.message);
        }
      };
    },

    // SCREEN 6: PLATFORM CONFIGURATION (Capabilities & Ordering Models)
    async 'platform-config'(el, ctx) {
      const detail = await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}`);
      const p = detail.platform;
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Capabilities &amp; Ordering Models — ${esc(p.name)}</h3>
          <p class="muted">Adapter Manifest (<code>${esc(detail.adapterManifest.adapterKey)}</code>): ${esc(detail.adapterManifest.description)}</p>
          <div class="field">
            <label>Enabled Ordering Models</label>
            <div class="chips">
              ${ALL_MODELS.map(
                ([k, label]) =>
                  `<label class="pi-check"><input type="checkbox" class="pc-model" value="${k}" ${p.orderingModels.includes(k) ? 'checked' : ''} /> ${esc(label)}</label>`
              ).join('')}
            </div>
          </div>
          <div class="field">
            <label>Enabled Integration Capabilities</label>
            <div class="chips">
              ${ALL_CAPS.map(
                (cap) =>
                  `<label class="pi-check"><input type="checkbox" class="pc-cap" value="${cap}" ${p.capabilities.includes(cap) ? 'checked' : ''} /> ${cap}</label>`
              ).join('')}
            </div>
          </div>
          <button class="btn" id="saveCfgBtn">Save Configuration</button>
        </div>
      `;
      document.getElementById('saveCfgBtn').onclick = async () => {
        try {
          await api(`/admin/integrations/platforms/${p.id}`, {
            method: 'PATCH',
            body: {
              orderingModels: [...document.querySelectorAll('.pc-model:checked')].map((i) => i.value),
              capabilities: [...document.querySelectorAll('.pc-cap:checked')].map((i) => i.value),
            },
          });
          toast('Capabilities & ordering models saved');
          ctx.reload();
        } catch (e) {
          toast(e.message);
        }
      };
    },

    // SCREEN 7: API AUTHENTICATION
    async 'api-auth'(el, ctx) {
      const detail = await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}`);
      const cfg = detail.apiConfig;
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">API Authentication — ${esc(detail.platform.name)}</h3>
          <div class="pi-form-grid">
            <div class="field">
              <label>Authentication Method</label>
              <select id="aaMethod">
                ${['API_KEY', 'OAUTH2_CLIENT_CREDENTIALS', 'BEARER_TOKEN', 'HMAC_SIGNED', 'MTLS', 'NONE']
                  .map((m) => `<option value="${m}" ${cfg?.authMethod === m ? 'selected' : ''}>${m}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field"><label>Request Timeout (ms)</label><input id="aaTimeout" type="number" value="${cfg?.timeoutMs ?? 8000}" /></div>
            <div class="field"><label>Rate Limit (req/min)</label><input id="aaRate" type="number" value="${cfg?.rateLimitPerMinute ?? 120}" /></div>
            <div class="field"><label>Retry Max Attempts</label><input id="aaRetry" type="number" value="${cfg?.retryMaxAttempts ?? 3}" /></div>
          </div>
          <div style="display:flex;gap:10px">
            <button class="btn" id="saveAuthBtn">Update Auth Settings</button>
            <button class="btn secondary" id="testAuthBtn">Verify Authentication Live</button>
          </div>
          <pre id="aaOutput" class="pi-pre" style="display:none;margin-top:12px"></pre>
        </div>
      `;
      document.getElementById('saveAuthBtn').onclick = async () => {
        try {
          await api(`/admin/integrations/platforms/${detail.platform.id}/api-config`, {
            method: 'PATCH',
            body: {
              authMethod: document.getElementById('aaMethod').value,
              timeoutMs: Number(document.getElementById('aaTimeout').value),
              rateLimitPerMinute: Number(document.getElementById('aaRate').value),
              retryMaxAttempts: Number(document.getElementById('aaRetry').value),
            },
          });
          toast('Authentication settings updated');
        } catch (e) {
          toast(e.message);
        }
      };
      document.getElementById('testAuthBtn').onclick = async () => {
        const out = document.getElementById('aaOutput');
        out.style.display = 'block';
        try {
          const r = await api(`/admin/integrations/platforms/${detail.platform.id}/test`, {
            method: 'POST',
            body: { operation: 'authenticate' },
          });
          out.textContent = JSON.stringify(r, null, 2);
          toast('Authentication verified');
        } catch (e) {
          out.textContent = e.message;
          toast(e.message);
        }
      };
    },

    // SCREEN 8: API CREDENTIAL MANAGEMENT (Encrypted AES-256-GCM Vault)
    async 'api-credentials'(el, ctx) {
      const creds = await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}/credentials`);
      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <h3 style="margin-top:0">Encrypted Credential Vault (AES-256-GCM)</h3>
          <p class="muted">Secrets are encrypted at rest and never returned in plaintext to browsers, mobile apps, or public logs.</p>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Label</th><th>Vault Ref</th><th>Method</th><th>Masked Key</th><th>Rotated</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${creds
                  .map(
                    (c) => `
                  <tr>
                    <td><strong>${esc(c.label)}</strong></td>
                    <td><code>${esc(c.keyRef)}</code></td>
                    <td>${esc(c.authMethod)}</td>
                    <td><code>${esc(c.maskedPreview)}</code></td>
                    <td>${new Date(c.rotatedAt).toLocaleString()}</td>
                    <td><span class="badge ${c.status === 'ACTIVE' ? 'success' : 'danger'}">${esc(c.status)}</span></td>
                    <td>${c.status === 'ACTIVE' ? `<button class="btn danger sm rev-cred" data-id="${c.id}">Revoke</button>` : '—'}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card card-pad">
          <div class="pi-form-header">
            <h3 style="margin:0">Add / Rotate Encrypted Credential</h3>
            <div class="muted" style="font-size:12px;font-weight:700">${REQ} Required fields</div>
          </div>
          <div id="crFormErrors" class="form-error-summary hidden" role="alert"></div>
          <div class="pi-form-grid">
            <div class="field"><label for="crLabel">Label ${REQ}</label><input id="crLabel" required value="Rotated Production Key" /></div>
            <div class="field"><label for="crClient">Client ID</label><input id="crClient" placeholder="cli_..." /></div>
            <div class="field"><label for="crKey">New API Key ${REQ}</label><input id="crKey" type="password" placeholder="Encrypted immediately on server" /></div>
            <div class="field"><label for="crSec">New Client Secret</label><input id="crSec" type="password" placeholder="Optional OAuth secret" /></div>
          </div>
          <button class="btn" id="addCredBtn">Encrypt &amp; Store Credential</button>
        </div>
      `;
      el.querySelectorAll('.rev-cred').forEach((b) => {
        b.onclick = async () => {
          try {
            await api(`/admin/integrations/credentials/${b.dataset.id}/revoke`, { method: 'POST' });
            toast('Credential revoked');
            ctx.reload();
          } catch (e) {
            toast(e.message);
          }
        };
      });
      document.getElementById('addCredBtn').onclick = async () => {
        clearFormErrors(el);
        const label = document.getElementById('crLabel').value.trim();
        const clientId = document.getElementById('crClient').value.trim();
        const apiKey = document.getElementById('crKey').value.trim();
        const clientSecret = document.getElementById('crSec').value.trim();
        const issues = [];
        if (label.length < 2) issues.push({ path: 'crLabel', message: 'Credential Label is required (at least 2 characters).' });
        if (!apiKey && !clientSecret) issues.push({ path: 'crKey', message: 'Enter either a New API Key or a Client Secret to store.' });
        if (issues.length) {
          renderValidationSummary('crFormErrors', issues);
          issues.forEach((i) => setInlineFieldError(i.path, i.message));
          return;
        }
        try {
          await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}/credentials`, {
            method: 'POST',
            body: {
              label,
              clientId: clientId || undefined,
              apiKey: apiKey || undefined,
              clientSecret: clientSecret || undefined,
            },
          });
          toast('Credential encrypted & stored in vault');
          ctx.reload();
        } catch (e) {
          renderValidationSummary('crFormErrors', [{ message: e.message }], e.requestId);
          toast(e.message);
        }
      };
    },

    // SCREEN 9: API ENDPOINT CONFIGURATION
    async 'api-endpoints'(el, ctx) {
      const detail = await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}`);
      const cfg = detail.apiConfig;
      const ep = cfg?.endpoints || {};
      el.innerHTML = `
        <div class="card card-pad">
          <div class="pi-form-header">
            <div>
              <h3 style="margin:0">API Endpoint Configuration — ${esc(detail.platform.name)}</h3>
              <p class="muted" style="margin:4px 0 0">SSRF Protection active: localhost, private RFC1918 IPs, and non-HTTPS endpoints are rejected by the server.</p>
            </div>
            <div class="muted" style="font-size:12px;font-weight:700">${REQ} Required fields</div>
          </div>
          <div id="epCfgErrors" class="form-error-summary hidden" role="alert"></div>
          <div class="pi-form-grid">
            <div class="field"><label for="epBase">Base URL (HTTPS) ${REQ}</label><input id="epBase" required type="url" value="${esc(cfg?.baseUrl || '')}" placeholder="https://api.partner.com/v1" /></div>
            <div class="field"><label for="epVer">API Version ${REQ}</label><input id="epVer" required value="${esc(cfg?.apiVersion || 'v1')}" /></div>
            <div class="field"><label for="epHealth">Health Path ${REQ}</label><input id="epHealth" required value="${esc(ep.health || '/health')}" /></div>
            <div class="field"><label for="epRest">Restaurants Path ${REQ}</label><input id="epRest" required value="${esc(ep.restaurants || '/restaurants')}" /></div>
            <div class="field"><label for="epMenus">Menus Path ${REQ}</label><input id="epMenus" required value="${esc(ep.menus || '/menus/items')}" /></div>
            <div class="field"><label for="epPrices">Prices Path</label><input id="epPrices" value="${esc(ep.prices || '/menus/prices')}" /></div>
            <div class="field"><label for="epQuote">Quote Path</label><input id="epQuote" value="${esc(ep.quote || '/quotes')}" /></div>
            <div class="field"><label for="epOrders">Orders Path ${REQ}</label><input id="epOrders" required value="${esc(ep.orders || '/orders')}" /></div>
          </div>
          <button class="btn" id="saveEpBtn">Save Endpoint Paths</button>
        </div>
      `;
      document.getElementById('saveEpBtn').onclick = async () => {
        clearFormErrors(el);
        const baseUrl = document.getElementById('epBase').value.trim();
        const apiVersion = document.getElementById('epVer').value.trim();
        const health = document.getElementById('epHealth').value.trim();
        const restaurants = document.getElementById('epRest').value.trim();
        const menus = document.getElementById('epMenus').value.trim();
        const orders = document.getElementById('epOrders').value.trim();
        const issues = [];
        if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(baseUrl)) issues.push({ path: 'epBase', message: 'Base URL must be a valid public URL starting with https://.' });
        if (!apiVersion) issues.push({ path: 'epVer', message: 'API Version is required (e.g. v1).' });
        if (!health.startsWith('/')) issues.push({ path: 'epHealth', message: 'Health Path must start with / (e.g. /health).' });
        if (!restaurants.startsWith('/')) issues.push({ path: 'epRest', message: 'Restaurants Path must start with / (e.g. /restaurants).' });
        if (!menus.startsWith('/')) issues.push({ path: 'epMenus', message: 'Menus Path must start with / (e.g. /menus/items).' });
        if (!orders.startsWith('/')) issues.push({ path: 'epOrders', message: 'Orders Path must start with / (e.g. /orders).' });
        if (issues.length) {
          renderValidationSummary('epCfgErrors', issues);
          issues.forEach((i) => setInlineFieldError(i.path, i.message));
          return;
        }
        try {
          await api(`/admin/integrations/platforms/${detail.platform.id}/api-config`, {
            method: 'PATCH',
            body: {
              baseUrl,
              apiVersion,
              endpoints: {
                health,
                restaurants,
                menus,
                prices: document.getElementById('epPrices').value.trim(),
                quote: document.getElementById('epQuote').value.trim(),
                orders,
              },
            },
          });
          toast('API endpoints saved');
        } catch (e) {
          renderValidationSummary('epCfgErrors', [{ message: e.message }], e.requestId);
          toast(e.message);
        }
      };
    },

    // SCREEN 10: WEBHOOK CONFIGURATION
    async webhooks(el, ctx) {
      const detail = await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}`);
      const wh = detail.webhook;
      el.innerHTML = `
        <div class="card card-pad">
          <div class="pi-form-header">
            <h3 style="margin:0">Webhook Configuration — ${esc(detail.platform.name)}</h3>
            <div class="muted" style="font-size:12px;font-weight:700">${REQ} Required fields</div>
          </div>
          <div id="whFormErrors" class="form-error-summary hidden" role="alert"></div>
          <div class="pi-form-grid">
            <div class="field"><label for="whUrl">Inbound / Callback Webhook URL (HTTPS) ${REQ}</label><input id="whUrl" required type="url" value="${esc(wh?.webhookUrl || '')}" placeholder="https://api.rasviyo.in/api/v1/webhooks/..." /></div>
            <div class="field"><label>Current Masked Signing Secret</label><input disabled value="${esc(wh?.maskedSecret || 'Not set')}" /></div>
            <div class="field"><label for="whSec">Rotate Signing Secret (min 8 chars)</label><input id="whSec" type="password" placeholder="Leave blank to keep current" /></div>
            <div class="field"><label for="whEvents">Subscribed Events (comma separated) ${REQ}</label><input id="whEvents" required value="${esc((wh?.subscribedEvents || []).join(', '))}" placeholder="order.created, order.updated, menu.updated" /></div>
          </div>
          <label class="pi-check" style="margin-bottom:14px"><input type="checkbox" id="whVerify" ${wh?.verifySignature ? 'checked' : ''} /> Require HMAC-SHA256 Signature Verification (<code>x-platform-signature</code>)</label>
          <p class="muted" style="font-size:12px">Last received: ${wh?.lastReceivedAt ? new Date(wh.lastReceivedAt).toLocaleString() : 'Never'} · Verified: ${wh?.lastVerifiedOk ? 'Yes' : '—'}</p>
          <button class="btn" id="saveWhBtn">Save Webhook Configuration</button>
        </div>
      `;
      document.getElementById('saveWhBtn').onclick = async () => {
        clearFormErrors(el);
        const webhookUrl = document.getElementById('whUrl').value.trim();
        const signingSecret = document.getElementById('whSec').value.trim();
        const subscribedEvents = document.getElementById('whEvents').value.split(',').map((s) => s.trim()).filter(Boolean);
        const issues = [];
        if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(webhookUrl)) issues.push({ path: 'whUrl', message: 'Webhook URL must be a valid HTTPS URL.' });
        if (signingSecret && signingSecret.length < 8) issues.push({ path: 'whSec', message: 'Signing Secret must be at least 8 characters.' });
        if (!subscribedEvents.length) issues.push({ path: 'whEvents', message: 'Enter at least one subscribed webhook event.' });
        if (issues.length) {
          renderValidationSummary('whFormErrors', issues);
          issues.forEach((i) => setInlineFieldError(i.path, i.message));
          return;
        }
        try {
          await api(`/admin/integrations/platforms/${detail.platform.id}/webhook`, {
            method: 'PATCH',
            body: {
              webhookUrl,
              signingSecret: signingSecret || undefined,
              verifySignature: document.getElementById('whVerify').checked,
              subscribedEvents,
            },
          });
          toast('Webhook updated');
          ctx.reload();
        } catch (e) {
          renderValidationSummary('whFormErrors', [{ message: e.message }], e.requestId);
          toast(e.message);
        }
      };
    },
  });
})();
