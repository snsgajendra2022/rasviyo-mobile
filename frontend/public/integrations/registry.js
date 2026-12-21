/* ==================== PLATFORM INTEGRATIONS MODULE REGISTRY (35 SUPER ADMIN SCREENS) ==================== */
(function () {
  const STATUS_META = {
    CONNECTED: { label: 'Connected', cls: 'success' },
    DISCONNECTED: { label: 'Disconnected', cls: 'neutral' },
    SYNCHRONIZING: { label: 'Synchronizing', cls: 'info' },
    AUTH_EXPIRED: { label: 'Authentication Expired', cls: 'danger' },
    CONFIG_REQUIRED: { label: 'Configuration Required', cls: 'warning' },
    RATE_LIMITED: { label: 'Rate Limited', cls: 'warning' },
    MAINTENANCE: { label: 'Maintenance', cls: 'warning' },
    FAILED: { label: 'Failed', cls: 'danger' },
  };

  const SCREENS = [
    // Rasviyo Connect — Universal Website Hub (100+ -> 1,000+ Websites)
    { id: 'rasviyo-connect', num: 0, group: 'Rasviyo Connect (Websites)', title: 'Website Connection Hub (6-Step Wizard & AI)' },
    // Overview & Onboarding
    { id: 'dashboard', num: 1, group: 'Overview & Platforms', title: 'Integration Dashboard' },
    { id: 'connected', num: 2, group: 'Overview & Platforms', title: 'Connected Platforms' },
    { id: 'available', num: 3, group: 'Overview & Platforms', title: 'Available Integrations' },
    { id: 'add-platform', num: 4, group: 'Overview & Platforms', title: 'Add New Platform' },
    { id: 'edit-platform', num: 5, group: 'Overview & Platforms', title: 'Edit Platform' },
    { id: 'platform-config', num: 6, group: 'Configuration & Auth', title: 'Platform Configuration' },
    { id: 'api-auth', num: 7, group: 'Configuration & Auth', title: 'API Authentication' },
    { id: 'api-credentials', num: 8, group: 'Configuration & Auth', title: 'API Credential Management' },
    { id: 'api-endpoints', num: 9, group: 'Configuration & Auth', title: 'API Endpoint Configuration' },
    { id: 'webhooks', num: 10, group: 'Configuration & Auth', title: 'Webhook Configuration' },
    // Mapping & Synchronization
    { id: 'field-mapping', num: 11, group: 'Data & Geo Mapping', title: 'Field Mapping' },
    { id: 'restaurant-mapping', num: 12, group: 'Data & Geo Mapping', title: 'Restaurant Mapping' },
    { id: 'menu-mapping', num: 13, group: 'Data & Geo Mapping', title: 'Menu Mapping' },
    { id: 'category-mapping', num: 14, group: 'Data & Geo Mapping', title: 'Category Mapping' },
    { id: 'location-mapping', num: 15, group: 'Data & Geo Mapping', title: 'Location Mapping & Geo' },
    { id: 'price-sync', num: 16, group: 'Synchronization', title: 'Price Synchronization' },
    { id: 'inventory-sync', num: 17, group: 'Synchronization', title: 'Inventory Synchronization' },
    { id: 'order-sync', num: 18, group: 'Synchronization', title: 'Order Synchronization' },
    { id: 'payment-sync', num: 19, group: 'Synchronization', title: 'Payment Synchronization' },
    { id: 'delivery-sync', num: 20, group: 'Synchronization', title: 'Delivery Tracking Sync' },
    // Operations, Health, Finance & Governance
    { id: 'activity-logs', num: 21, group: 'Logs, Retries & Health', title: 'Integration Activity Logs' },
    { id: 'failed-records', num: 22, group: 'Logs, Retries & Health', title: 'Failed Sync Records' },
    { id: 'retry-management', num: 23, group: 'Logs, Retries & Health', title: 'Retry Management' },
    { id: 'health-monitoring', num: 24, group: 'Logs, Retries & Health', title: 'Integration Health Monitoring' },
    { id: 'commissions', num: 25, group: 'Finance & Analytics', title: 'Platform Commission Config' },
    { id: 'settlements', num: 26, group: 'Finance & Analytics', title: 'Platform Settlement Mgmt' },
    { id: 'api-usage', num: 27, group: 'Finance & Analytics', title: 'API Usage Reports' },
    { id: 'analytics', num: 28, group: 'Finance & Analytics', title: 'Platform Performance Analytics' },
    { id: 'permissions', num: 29, group: 'Security & Controls', title: 'Integration Permissions' },
    { id: 'audit-history', num: 30, group: 'Security & Controls', title: 'Platform Audit History' },
    { id: 'enable-disable', num: 31, group: 'Security & Controls', title: 'Enable / Disable Integration' },
    { id: 'maintenance-mode', num: 32, group: 'Security & Controls', title: 'Platform Maintenance Mode' },
    { id: 'testing-console', num: 33, group: 'Security & Controls', title: 'Integration Testing Console' },
    { id: 'error-dashboard', num: 34, group: 'Security & Controls', title: 'Integration Error Dashboard' },
    { id: 'platform-overview', num: 35, group: 'Security & Controls', title: 'Platform Details & Overview' },
  ];

  const piState = {
    activeScreen: 'dashboard',
    selectedPlatformId: 'plat_direct_kk',
    prefillTemplate: null,
    screenSearch: '',
  };

  function statusBadge(status) {
    const m = STATUS_META[status] || { label: status || 'Unknown', cls: 'neutral' };
    return `<span class="badge ${m.cls}">${m.label}</span>`;
  }

  function cleanName(name) {
    return String(name ?? '')
      .replace(/\s*\(Demo Sandbox\)/gi, '')
      .replace(/\s*\(Demo\)/gi, '')
      .trim();
  }

  function formatAuthBadge(auth) {
    const map = {
      AUTHORIZED: { label: 'Authorized', cls: 'success' },
      PENDING_AUTHORIZATION: { label: 'Pending Approval', cls: 'warning' },
      SANDBOX_DEMO: { label: 'Partner Staging', cls: 'info' },
      REVOKED: { label: 'Revoked', cls: 'danger' },
    };
    const m = map[auth] || { label: auth || 'Authorized', cls: 'neutral' };
    return `<span class="badge ${m.cls}">${m.label}</span>`;
  }

  function formatModeBadge(isSandbox) {
    return isSandbox
      ? '<span class="badge info">Partner API</span>'
      : '<span class="badge success">Live Production</span>';
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function money(minor) {
    return `₹${(Number(minor || 0) / 100).toFixed(2)}`;
  }

  function adminApi(path, opts = {}) {
    return window.kkApi(path, opts);
  }

  const handlers = {};

  function registerScreens(map) {
    Object.assign(handlers, map);
  }

  async function renderPlatformIntegrations(root) {
    let platforms = [];
    try {
      platforms = await adminApi('/admin/integrations/platforms');
    } catch (e) {
      root.innerHTML = `<div class="card card-pad"><h3>Platform Integrations Access Required</h3><p class="muted">${esc(e.message)}</p></div>`;
      return;
    }

    if (platforms.length > 0 && !platforms.some((p) => p.id === piState.selectedPlatformId)) {
      piState.selectedPlatformId = platforms[0].id;
    }

    const groups = [...new Set(SCREENS.map((s) => s.group))];
    const q = piState.screenSearch.trim().toLowerCase();

    root.innerHTML = `
      <div class="pi-shell">
        <aside class="pi-sidebar card">
          <div class="pi-sidebar-head">
            <div>
              <div class="pi-kicker">SUPER ADMIN MODULE</div>
              <h3 style="margin:2px 0 0">Platform Integrations</h3>
              <p class="muted" style="font-size:12px;margin:2px 0 0">35 Enterprise Screens · Live MySQL</p>
            </div>
          </div>
          <div style="padding:10px 12px;border-bottom:1px solid var(--line)">
            <input id="piScreenFilter" placeholder="Filter 35 screens..." value="${esc(piState.screenSearch)}" style="width:100%;padding:7px 10px;border:1px solid var(--line);border-radius:8px;font-size:12px" />
          </div>
          <div class="pi-nav-scroll">
            ${groups
              .map((grp) => {
                const items = SCREENS.filter(
                  (s) => s.group === grp && (!q || s.title.toLowerCase().includes(q) || String(s.num) === q)
                );
                if (items.length === 0) return '';
                return `
                  <div class="pi-group-label">${esc(grp)}</div>
                  ${items
                    .map(
                      (s) => `
                    <button class="pi-nav-item ${piState.activeScreen === s.id ? 'active' : ''}" data-screen="${s.id}">
                      <span class="pi-num">${String(s.num).padStart(2, '0')}</span>
                      <span>${esc(s.title)}</span>
                    </button>`
                    )
                    .join('')}
                `;
              })
              .join('')}
          </div>
          <div style="padding:10px 12px;border-top:1px solid var(--line);font-size:12px">
            <a href="http://localhost:4000/api/docs" target="_blank" style="color:var(--primary);font-weight:700;text-decoration:none">Open Swagger / OpenAPI Docs ↗</a>
          </div>
        </aside>

        <section class="pi-main">
          <div class="pi-context-bar card card-pad">
            <div class="row" style="flex-wrap:wrap;gap:12px">
              <div>
                <div class="pi-kicker">ACTIVE SCREEN · #${SCREENS.find((s) => s.id === piState.activeScreen)?.num ?? 1} OF 35</div>
                <h2 style="margin:2px 0 0">${esc(SCREENS.find((s) => s.id === piState.activeScreen)?.title ?? 'Integration Dashboard')}</h2>
              </div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <label style="font-size:12px;font-weight:700;color:var(--ink-secondary)">Selected Platform:</label>
                <select id="piPlatformPicker" style="padding:8px 10px;border:1px solid var(--line);border-radius:10px;font-weight:600">
                  ${platforms
                    .map(
                      (p) =>
                        `<option value="${p.id}" ${p.id === piState.selectedPlatformId ? 'selected' : ''}>${esc(cleanName(p.name))}</option>`
                    )
                    .join('')}
                </select>
                <button class="btn secondary sm" id="piQuickAddBtn">+ Add Platform</button>
              </div>
            </div>
          </div>
          <div id="piScreenBody"><div class="loading">Loading screen...</div></div>
        </section>
      </div>
    `;

    document.getElementById('piScreenFilter').oninput = (e) => {
      piState.screenSearch = e.target.value;
      renderPlatformIntegrations(root);
    };

    document.querySelectorAll('.pi-nav-item').forEach((btn) => {
      btn.onclick = () => {
        piState.activeScreen = btn.dataset.screen;
        renderPlatformIntegrations(root);
      };
    });

    document.getElementById('piPlatformPicker').onchange = (e) => {
      piState.selectedPlatformId = e.target.value;
      renderCurrentScreen();
    };

    document.getElementById('piQuickAddBtn').onclick = () => {
      piState.prefillTemplate = null;
      piState.activeScreen = 'add-platform';
      renderPlatformIntegrations(root);
    };

    async function renderCurrentScreen() {
      const container = document.getElementById('piScreenBody');
      if (!container) return;
      const fn = handlers[piState.activeScreen];
      if (!fn) {
        container.innerHTML = `<div class="card card-pad"><p class="muted">Screen '${esc(piState.activeScreen)}' handler not registered.</p></div>`;
        return;
      }
      container.innerHTML = '<div class="loading">Loading live data...</div>';
      try {
        await fn(container, {
          platforms,
          selectedPlatformId: piState.selectedPlatformId,
          selectPlatform: (id) => {
            piState.selectedPlatformId = id;
          },
          navigate: (screenId, opts = {}) => {
            if (opts.platformId) piState.selectedPlatformId = opts.platformId;
            if (opts.template !== undefined) piState.prefillTemplate = opts.template;
            piState.activeScreen = screenId;
            renderPlatformIntegrations(root);
          },
          reload: () => renderPlatformIntegrations(root),
          prefillTemplate: piState.prefillTemplate,
        });
      } catch (e) {
        container.innerHTML = `<div class="card card-pad"><h3>Error Loading Screen</h3><p class="muted">${esc(e.message)}</p></div>`;
      }
    }

    await renderCurrentScreen();
  }

  window.KKIntegrations = {
    SCREENS,
    statusBadge,
    cleanName,
    formatAuthBadge,
    formatModeBadge,
    esc,
    money,
    api: adminApi,
    toast: (msg) => window.kkToast(msg),
    registerScreens,
    render: renderPlatformIntegrations,
  };
})();
