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

  function platformFieldErrors(error) {
    const issues = error?.details?.issues || [];
    const labels = {
      code: 'Use only letters, numbers, hyphens, or underscores (for example: ZOMATO_IN).',
      supportEmail: 'Enter a valid support email (for example: integrations@company.com).',
      supportPhone: 'Enter a support phone number with at least 6 characters.',
      websiteUrl: 'Enter a complete website URL starting with https://.',
      apiBaseUrl: 'Enter a complete API URL starting with https://.',
      name: 'Platform name must contain at least 2 characters.',
      organization: 'Organization must contain at least 2 characters.',
      ownerName: 'Integration owner must contain at least 2 characters.',
      orderingModels: 'Select at least one ordering model.',
      capabilities: 'Select at least one integration capability.',
    };
    return issues.map((issue) => ({
      path: issue.path?.[0],
      message: labels[issue.path?.[0]] || issue.message || 'Check this value.',
    }));
  }

  function showPlatformFormErrors(error) {
    const issues = platformFieldErrors(error);
    document.querySelectorAll('.pi-field-error').forEach((el) => el.remove());
    document.querySelectorAll('.pi-invalid').forEach((el) => el.classList.remove('pi-invalid'));
    let summary = document.getElementById('npFormErrors');
    if (!summary) return;
    const requestId = error?.requestId ? ` Request ID: ${error.requestId}` : '';
    summary.innerHTML = `<strong>Fix ${issues.length || 1} field${issues.length === 1 ? '' : 's'} before registering.</strong>${requestId}<ul>${(issues.length ? issues : [{ message: error.message }]).map((i) => `<li>${esc(i.message)}</li>`).join('')}</ul>`;
    summary.classList.remove('hidden');
    issues.forEach(({ path, message }) => {
      const input = document.getElementById(`np${path.charAt(0).toUpperCase()}${path.slice(1)}`);
      if (input) {
        input.classList.add('pi-invalid');
        const note = document.createElement('div');
        note.className = 'pi-field-error';
        note.textContent = message;
        input.parentElement.appendChild(note);
      }
    });
    summary.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
                    ? `<button class="btn sm sync-existing" data-id="${existing.id}">Sync All Products</button>
                       <button class="btn secondary sm manage-existing" data-id="${existing.id}">Manage</button>`
                    : `<button class="btn sm connect-now" data-idx="${idx}">Connect &amp; Sync Products</button>
                       <button class="btn secondary sm use-tpl" data-idx="${idx}">Configure Credentials</button>`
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

      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Register New Integration Platform</h3>
          <p class="muted">Credentials are encrypted with AES-256-GCM on the backend vault. HTTPS public URLs only (SSRF guard active).</p>
          <div class="pi-form-grid">
            <div class="field"><label>Platform Name</label><input id="npName" value="${esc(tpl?.name || '')}" placeholder="e.g. UrbanPiper / ONDC Seller NP" /></div>
            <div class="field"><label>Platform Code</label><input id="npCode" value="${esc(tpl?.code ? tpl.code + '_' + Math.floor(Math.random() * 90 + 10) : '')}" placeholder="e.g. URBANPIPER_IN" pattern="[A-Za-z0-9_-]+" /><small class="field-help">Letters, numbers, hyphens and underscores only.</small></div>
            <div class="field"><label>Logo Monogram</label><input id="npLogo" value="${esc(tpl?.logo || 'PL')}" maxlength="4" /></div>
            <div class="field">
              <label>Platform Category</label>
              <select id="npCategory">
                ${['AGGREGATOR_MARKETPLACE','ONDC_NETWORK','RESTAURANT_WEBSITE','RESTAURANT_CHAIN','CLOUD_KITCHEN','INDEPENDENT_DELIVERY_APP','POS_SYSTEM','ERP_SYSTEM','HOTEL_RESTAURANT','QR_ORDERING','CUSTOM_API']
                  .map((c) => `<option value="${c}" ${tpl?.category === c ? 'selected' : ''}>${c}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field"><label>Business Organization</label><input id="npOrg" placeholder="e.g. Partner Commerce Pvt Ltd" /></div>
            <div class="field"><label>Integration Owner</label><input id="npOwner" value="Super Admin Team" /></div>
            <div class="field"><label>Website URL (HTTPS)</label><input id="npWeb" type="url" value="${esc(tpl?.defaultBaseUrl?.replace(/\/api.*/, '') || 'https://partner.example.com')}" /><small class="field-help">Must begin with https://</small></div>
            <div class="field"><label>Support Email</label><input id="npEmail" type="email" value="integrations@partner.example.com" placeholder="integrations@company.com" /></div>
            <div class="field"><label>Support Phone</label><input id="npPhone" type="tel" value="+91-1800-555-0199" placeholder="+91 1800 555 0199" /></div>
            <div class="field">
              <label>Integration Adapter</label>
              <select id="npAdapter">
                ${avail.adapters.map((a) => `<option value="${a.adapterKey}" ${tpl?.adapterKey === a.adapterKey ? 'selected' : ''}>${esc(a.displayName)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>Authorization Status</label>
              <select id="npAuthStatus">
                <option value="AUTHORIZED" selected>AUTHORIZED (Live Production)</option>
                <option value="PENDING_AUTHORIZATION">PENDING_AUTHORIZATION</option>
                <option value="SANDBOX_DEMO">Partner Staging</option>
              </select>
            </div>
            <div class="field"><label>API Base URL (HTTPS only)</label><input id="npBaseUrl" type="url" value="${esc(tpl?.defaultBaseUrl || 'https://api.partner.example.com/v1')}" /><small class="field-help">Public HTTPS endpoint only.</small></div>
            <div class="field"><label>API Version</label><input id="npVer" value="v1" /></div>
            <div class="field">
              <label>Authentication Method</label>
              <select id="npAuthMethod">
                <option value="OAUTH2_CLIENT_CREDENTIALS">OAuth 2.0 Client Credentials</option>
                <option value="API_KEY">API Key</option>
                <option value="BEARER_TOKEN">Bearer Token</option>
                <option value="HMAC_SIGNED">HMAC Signed</option>
              </select>
            </div>
            <div class="field"><label>Client ID</label><input id="npClientId" placeholder="client_id_..." /></div>
            <div class="field"><label>API Key / Client Secret (Encrypted at rest)</label><input id="npApiKey" type="password" placeholder="Stored in AES-256-GCM vault" /></div>
            <div class="field"><label>Timeout (ms)</label><input id="npTimeout" type="number" value="8000" /></div>
            <div class="field"><label>Rate Limit (req/min)</label><input id="npRate" type="number" value="120" /></div>
          </div>

          <div class="field"><label>Description</label><textarea id="npDesc" rows="2">${esc(tpl?.description || '')}</textarea></div>

          <div class="field">
            <label>Supported Ordering Models</label>
            <div class="chips">
              ${ALL_MODELS.map(
                ([k, label]) =>
                  `<label class="pi-check"><input type="checkbox" class="np-model" value="${k}" ${(tpl?.supportedOrderingModels || ['RESTAURANT_WEBSITE']).includes(k) ? 'checked' : ''} /> ${esc(label)}</label>`
              ).join('')}
            </div>
          </div>

          <div class="field">
            <label>Integration Capabilities (15 Standard Capabilities)</label>
            <div class="chips">
              ${ALL_CAPS.map(
                (cap) =>
                  `<label class="pi-check"><input type="checkbox" class="np-cap" value="${cap}" ${(tpl?.defaultCapabilities || ['RESTAURANT_SYNC', 'MENU_SYNC', 'PRICE_SYNC', 'ORDER_PLACEMENT']).includes(cap) ? 'checked' : ''} /> ${cap}</label>`
              ).join('')}
            </div>
          </div>

          <div class="field">
            <label>Initial City Coverage</label>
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

          <div id="npFormErrors" class="form-error-summary hidden" role="alert"></div>
          <button class="btn" id="saveNewPlatformBtn">Register Platform Integration</button>
        </div>
      `;

      document.getElementById('saveNewPlatformBtn').onclick = async () => {
        try {
          document.getElementById('npFormErrors').classList.add('hidden');
          document.querySelectorAll('.pi-field-error').forEach((el) => el.remove());
          document.querySelectorAll('.pi-invalid').forEach((el) => el.classList.remove('pi-invalid'));
          const orderingModels = [...document.querySelectorAll('.np-model:checked')].map((i) => i.value);
          const capabilities = [...document.querySelectorAll('.np-cap:checked')].map((i) => i.value);
          const cityIds = [...document.querySelectorAll('.np-city:checked')].map((i) => i.value);
          const code = document.getElementById('npCode').value.trim().toUpperCase().replace(/\s+/g, '_');
          document.getElementById('npCode').value = code;
          const websiteUrl = document.getElementById('npWeb').value.trim();
          const apiBaseUrl = document.getElementById('npBaseUrl').value.trim();
          const supportEmail = document.getElementById('npEmail').value.trim();
          const supportPhone = document.getElementById('npPhone').value.trim();
          const clientErrors = [];
          if (!/^[A-Z0-9_-]+$/.test(code)) clientErrors.push({ path: 'code', message: 'Use only letters, numbers, hyphens, or underscores.' });
          if (!/^https:\/\//i.test(websiteUrl)) clientErrors.push({ path: 'websiteUrl', message: 'Website URL must start with https://.' });
          if (!/^https:\/\//i.test(apiBaseUrl)) clientErrors.push({ path: 'apiBaseUrl', message: 'API Base URL must start with https://.' });
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) clientErrors.push({ path: 'supportEmail', message: 'Enter a valid support email.' });
          if (supportPhone.length < 6) clientErrors.push({ path: 'supportPhone', message: 'Support phone must be at least 6 characters.' });
          if (!orderingModels.length) clientErrors.push({ path: 'orderingModels', message: 'Select at least one ordering model.' });
          if (!capabilities.length) clientErrors.push({ path: 'capabilities', message: 'Select at least one integration capability.' });
          if (clientErrors.length) {
            showPlatformFormErrors({ details: { issues: clientErrors }, message: 'Please review the highlighted fields.' });
            return;
          }
          const created = await api('/admin/integrations/platforms', {
            method: 'POST',
            body: {
              name: document.getElementById('npName').value,
              code,
              logo: document.getElementById('npLogo').value || 'PL',
              category: document.getElementById('npCategory').value,
              organization: document.getElementById('npOrg').value || 'Partner Org',
              ownerName: document.getElementById('npOwner').value || 'Super Admin',
              websiteUrl,
              supportEmail,
              supportPhone,
              adapterKey: document.getElementById('npAdapter').value,
              authorizationStatus: document.getElementById('npAuthStatus').value,
              isSandbox: document.getElementById('npAuthStatus').value !== 'AUTHORIZED',
              apiBaseUrl,
              apiVersion: document.getElementById('npVer').value,
              authMethod: document.getElementById('npAuthMethod').value,
              clientId: document.getElementById('npClientId').value || undefined,
              apiKey: document.getElementById('npApiKey').value || undefined,
              timeoutMs: Number(document.getElementById('npTimeout').value || 8000),
              rateLimitPerMinute: Number(document.getElementById('npRate').value || 120),
              description: document.getElementById('npDesc').value,
              orderingModels,
              capabilities,
              cityIds,
              pinCodes: ['474011'],
            },
          });
          const job = await api('/admin/integrations/sync/trigger', {
            method: 'POST',
            body: { platformId: created.id, syncType: 'FULL' },
          }).catch(() => null);
          toast(`Connected ${created.name}${job?.summary ? ` · ${job.summary}` : ''}`);
          ctx.navigate('platform-overview', { platformId: created.id, template: null });
        } catch (e) {
          if (e.code === 'INVALID_PLATFORM_CONFIG') showPlatformFormErrors(e);
          else toast(e.message);
        }
      };
    },

    // SCREEN 5: EDIT PLATFORM
    async 'edit-platform'(el, ctx) {
      const detail = await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}`);
      const p = detail.platform;
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Edit Platform — ${esc(p.name)}</h3>
          <div class="pi-form-grid">
            <div class="field"><label>Name</label><input id="epName" value="${esc(p.name)}" /></div>
            <div class="field"><label>Organization</label><input id="epOrg" value="${esc(p.organization)}" /></div>
            <div class="field"><label>Integration Owner</label><input id="epOwner" value="${esc(p.ownerName)}" /></div>
            <div class="field"><label>Website URL</label><input id="epWeb" value="${esc(p.websiteUrl)}" /></div>
            <div class="field"><label>Support Email</label><input id="epEmail" value="${esc(p.supportEmail)}" /></div>
            <div class="field"><label>Support Phone</label><input id="epPhone" value="${esc(p.supportPhone)}" /></div>
            <div class="field"><label>Sync Schedule (minutes)</label><input id="epSched" type="number" value="${p.syncScheduleMinutes}" /></div>
            <div class="field">
              <label>Authorization Status</label>
              <select id="epAuthStatus">
                ${['AUTHORIZED', 'SANDBOX_DEMO', 'PENDING_AUTHORIZATION', 'REVOKED']
                  .map((s) => `<option value="${s}" ${p.authorizationStatus === s ? 'selected' : ''}>${s}</option>`)
                  .join('')}
              </select>
            </div>
          </div>
          <div class="field"><label>Description</label><textarea id="epDesc" rows="2">${esc(p.description)}</textarea></div>
          <button class="btn" id="saveEditBtn">Save Platform Details</button>
        </div>
      `;
      document.getElementById('saveEditBtn').onclick = async () => {
        try {
          await api(`/admin/integrations/platforms/${p.id}`, {
            method: 'PATCH',
            body: {
              name: document.getElementById('epName').value,
              organization: document.getElementById('epOrg').value,
              ownerName: document.getElementById('epOwner').value,
              websiteUrl: document.getElementById('epWeb').value,
              supportEmail: document.getElementById('epEmail').value,
              supportPhone: document.getElementById('epPhone').value,
              syncScheduleMinutes: Number(document.getElementById('epSched').value || 15),
              authorizationStatus: document.getElementById('epAuthStatus').value,
              description: document.getElementById('epDesc').value,
            },
          });
          toast('Platform updated');
          ctx.reload();
        } catch (e) {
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
          <h3 style="margin-top:0">Add / Rotate Encrypted Credential</h3>
          <div class="pi-form-grid">
            <div class="field"><label>Label</label><input id="crLabel" value="Rotated Production Key" /></div>
            <div class="field"><label>Client ID</label><input id="crClient" placeholder="cli_..." /></div>
            <div class="field"><label>New API Key</label><input id="crKey" type="password" placeholder="Encrypted immediately on server" /></div>
            <div class="field"><label>New Client Secret</label><input id="crSec" type="password" placeholder="Optional OAuth secret" /></div>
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
        try {
          await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}/credentials`, {
            method: 'POST',
            body: {
              label: document.getElementById('crLabel').value,
              clientId: document.getElementById('crClient').value || undefined,
              apiKey: document.getElementById('crKey').value || undefined,
              clientSecret: document.getElementById('crSec').value || undefined,
            },
          });
          toast('Credential encrypted & stored in vault');
          ctx.reload();
        } catch (e) {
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
          <h3 style="margin-top:0">API Endpoint Configuration — ${esc(detail.platform.name)}</h3>
          <p class="muted">SSRF Protection active: localhost, private RFC1918 IPs, and non-HTTPS endpoints are rejected by the server.</p>
          <div class="pi-form-grid">
            <div class="field"><label>Base URL (HTTPS)</label><input id="epBase" value="${esc(cfg?.baseUrl || '')}" /></div>
            <div class="field"><label>API Version</label><input id="epVer" value="${esc(cfg?.apiVersion || 'v1')}" /></div>
            <div class="field"><label>Health Path</label><input id="epHealth" value="${esc(ep.health || '/health')}" /></div>
            <div class="field"><label>Restaurants Path</label><input id="epRest" value="${esc(ep.restaurants || '/restaurants')}" /></div>
            <div class="field"><label>Menus Path</label><input id="epMenus" value="${esc(ep.menus || '/menus')}" /></div>
            <div class="field"><label>Prices Path</label><input id="epPrices" value="${esc(ep.prices || '/prices')}" /></div>
            <div class="field"><label>Quote Path</label><input id="epQuote" value="${esc(ep.quote || '/quotes')}" /></div>
            <div class="field"><label>Orders Path</label><input id="epOrders" value="${esc(ep.orders || '/orders')}" /></div>
          </div>
          <button class="btn" id="saveEpBtn">Save Endpoint Paths</button>
        </div>
      `;
      document.getElementById('saveEpBtn').onclick = async () => {
        try {
          await api(`/admin/integrations/platforms/${detail.platform.id}/api-config`, {
            method: 'PATCH',
            body: {
              baseUrl: document.getElementById('epBase').value,
              apiVersion: document.getElementById('epVer').value,
              endpoints: {
                health: document.getElementById('epHealth').value,
                restaurants: document.getElementById('epRest').value,
                menus: document.getElementById('epMenus').value,
                prices: document.getElementById('epPrices').value,
                quote: document.getElementById('epQuote').value,
                orders: document.getElementById('epOrders').value,
              },
            },
          });
          toast('API endpoints saved');
        } catch (e) {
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
          <h3 style="margin-top:0">Webhook Configuration — ${esc(detail.platform.name)}</h3>
          <div class="pi-form-grid">
            <div class="field"><label>Inbound / Callback Webhook URL (HTTPS)</label><input id="whUrl" value="${esc(wh?.webhookUrl || '')}" /></div>
            <div class="field"><label>Current Masked Signing Secret</label><input disabled value="${esc(wh?.maskedSecret || 'Not set')}" /></div>
            <div class="field"><label>Rotate Signing Secret (min 8 chars)</label><input id="whSec" type="password" placeholder="Leave blank to keep current" /></div>
            <div class="field"><label>Subscribed Events (comma separated)</label><input id="whEvents" value="${esc((wh?.subscribedEvents || []).join(', '))}" /></div>
          </div>
          <label class="pi-check" style="margin-bottom:14px"><input type="checkbox" id="whVerify" ${wh?.verifySignature ? 'checked' : ''} /> Require HMAC-SHA256 Signature Verification (<code>x-platform-signature</code>)</label>
          <p class="muted" style="font-size:12px">Last received: ${wh?.lastReceivedAt ? new Date(wh.lastReceivedAt).toLocaleString() : 'Never'} · Verified: ${wh?.lastVerifiedOk ? 'Yes' : '—'}</p>
          <button class="btn" id="saveWhBtn">Save Webhook Configuration</button>
        </div>
      `;
      document.getElementById('saveWhBtn').onclick = async () => {
        try {
          await api(`/admin/integrations/platforms/${detail.platform.id}/webhook`, {
            method: 'PATCH',
            body: {
              webhookUrl: document.getElementById('whUrl').value,
              signingSecret: document.getElementById('whSec').value || undefined,
              verifySignature: document.getElementById('whVerify').checked,
              subscribedEvents: document.getElementById('whEvents').value.split(',').map((s) => s.trim()).filter(Boolean),
            },
          });
          toast('Webhook updated');
          ctx.reload();
        } catch (e) {
          toast(e.message);
        }
      };
    },
  });
})();
