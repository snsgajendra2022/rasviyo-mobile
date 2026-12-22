/* ==================== PLATFORM INTEGRATIONS MODULE REGISTRY (CLEAN COLLAPSIBLE UI) ==================== */
(function () {
  const STATUS_META = {
    CONNECTED: { label: 'Connected', cls: 'success' },
    FULL_ORDER_INTEGRATION: { label: 'Full Order Integration', cls: 'success' },
    SDK_AVAILABLE: { label: 'SDK Available', cls: 'success' },
    PLATFORM_IDENTIFIED: { label: 'Platform Identified', cls: 'info' },
    SDK_NOT_DETECTED: { label: 'SDK Not Detected (Info)', cls: 'info' },
    CATALOG_ONLY: { label: 'Catalogue Only', cls: 'warning' },
    MANUAL_FULFILLMENT: { label: 'Manual Fulfillment', cls: 'warning' },
    AUTHORIZATION_REQUIRED: { label: 'Authorization Required', cls: 'warning' },
    AUTHORIZATION_FAILED: { label: 'Authorization Failed', cls: 'danger' },
    API_DOCUMENTATION_REQUIRED: { label: 'API Docs Required', cls: 'warning' },
    AI_MAPPING_REQUIRED: { label: 'AI Mapping Required', cls: 'info' },
    MAPPING_REVIEW_REQUIRED: { label: 'Mapping Review Needed', cls: 'warning' },
    MANUAL_REVIEW_REQUIRED: { label: 'Manual Review Required', cls: 'danger' },
    SYNCING: { label: 'Syncing', cls: 'info' },
    SYNC_DELAYED: { label: 'Sync Delayed', cls: 'warning' },
    PERMISSION_DENIED: { label: 'Permission Denied', cls: 'danger' },
    CREDENTIAL_EXPIRED: { label: 'Credential Expired', cls: 'danger' },
    PROVIDER_UNAVAILABLE: { label: 'Provider Unavailable', cls: 'danger' },
    NOT_CONFIGURED: { label: 'Not Configured', cls: 'neutral' },
    DETECTING: { label: 'Detecting', cls: 'info' },
    TESTING: { label: 'Testing', cls: 'info' },
    DISCONNECTED: { label: 'Disconnected', cls: 'neutral' },
    SYNCHRONIZING: { label: 'Syncing', cls: 'info' },
    AUTH_EXPIRED: { label: 'Auth Expired', cls: 'danger' },
    CONFIG_REQUIRED: { label: 'Setup Needed', cls: 'warning' },
    RATE_LIMITED: { label: 'Rate Limited', cls: 'warning' },
    MAINTENANCE: { label: 'Maintenance', cls: 'warning' },
    FAILED: { label: 'Failed', cls: 'danger' },
  };

  const GROUP_META = {
    'Connect & MCP': { icon: '🌐', defaultOpen: true },
    'Enterprise AI Connect': { icon: '🚀', defaultOpen: true },
    'Overview': { icon: '📊', defaultOpen: false },
    'Configuration & Auth': { icon: '🔐', defaultOpen: false },
    'Data & Geo Mapping': { icon: '🗺️', defaultOpen: false },
    'Synchronization': { icon: '🔄', defaultOpen: false },
    'Health & Logs': { icon: '🩺', defaultOpen: false },
    'Finance & Controls': { icon: '🛡️', defaultOpen: false },
  };

  const SCREENS = [
    // Primary Workspaces (Pinned Open)
    { id: 'rasviyo-connect', icon: '🌐', group: 'Connect & MCP', title: 'Website Connect', badge: 'V4' },
    { id: 'onboarding-9step', icon: '🧭', group: 'Enterprise AI Connect', title: '9-Step Onboarding', badge: '9' },
    { id: 'connector-marketplace', icon: '🔌', group: 'Enterprise AI Connect', title: 'Connectors & Versions', badge: '23' },
    { id: 'capability-matrix', icon: '✅', group: 'Enterprise AI Connect', title: 'Capability Matrix', badge: '17' },
    { id: 'import-review', icon: '📥', group: 'Enterprise AI Connect', title: 'Import Review & AI Map' },
    { id: 'live-sync-monitor', icon: '⚡', group: 'Enterprise AI Connect', title: 'Live Sync & Outbox' },
    { id: 'order-routing-ops', icon: '📦', group: 'Enterprise AI Connect', title: 'Order Routing & Review' },
    { id: 'serviceability-zones', icon: '🗺️', group: 'Enterprise AI Connect', title: 'Serviceability Zones' },
    { id: 'ai-usage-notifications', icon: '🤖', group: 'Enterprise AI Connect', title: 'AI Usage & Alerts' },
    { id: 'swiggy-mcp', icon: '🧡', group: 'Connect & MCP', title: 'Swiggy MCP', badge: '62' },
    // Overview
    { id: 'dashboard', icon: '📊', group: 'Overview', title: 'Overview Dashboard' },
    { id: 'connected', icon: '✅', group: 'Overview', title: 'Connected Platforms' },
    { id: 'available', icon: '🧩', group: 'Overview', title: 'Available Platforms' },
    { id: 'add-platform', icon: '➕', group: 'Overview', title: 'Add Platform' },
    { id: 'edit-platform', icon: '✏️', group: 'Overview', title: 'Edit Platform' },
    // Configuration & Auth
    { id: 'platform-config', icon: '⚙️', group: 'Configuration & Auth', title: 'Platform Settings' },
    { id: 'api-auth', icon: '🔑', group: 'Configuration & Auth', title: 'API Authentication' },
    { id: 'api-credentials', icon: '🔒', group: 'Configuration & Auth', title: 'Credentials Vault' },
    { id: 'api-endpoints', icon: '🔗', group: 'Configuration & Auth', title: 'API Endpoints' },
    { id: 'webhooks', icon: '🪝', group: 'Configuration & Auth', title: 'Webhooks' },
    // Data & Geo Mapping
    { id: 'field-mapping', icon: '🧬', group: 'Data & Geo Mapping', title: 'Field Mapping' },
    { id: 'restaurant-mapping', icon: '🍽️', group: 'Data & Geo Mapping', title: 'Restaurants' },
    { id: 'menu-mapping', icon: '📋', group: 'Data & Geo Mapping', title: 'Menus' },
    { id: 'category-mapping', icon: '🏷️', group: 'Data & Geo Mapping', title: 'Categories' },
    { id: 'location-mapping', icon: '📍', group: 'Data & Geo Mapping', title: 'Locations & PINs' },
    // Synchronization
    { id: 'price-sync', icon: '₹', group: 'Synchronization', title: 'Price Sync' },
    { id: 'inventory-sync', icon: '📦', group: 'Synchronization', title: 'Inventory Sync' },
    { id: 'order-sync', icon: '🧾', group: 'Synchronization', title: 'Order Sync' },
    { id: 'payment-sync', icon: '💳', group: 'Synchronization', title: 'Payment Sync' },
    { id: 'delivery-sync', icon: '🛵', group: 'Synchronization', title: 'Delivery Tracking' },
    // Health & Logs
    { id: 'health-monitoring', icon: '💚', group: 'Health & Logs', title: 'Health Monitor' },
    { id: 'error-dashboard', icon: '⚠️', group: 'Health & Logs', title: 'Error Dashboard' },
    { id: 'activity-logs', icon: '📜', group: 'Health & Logs', title: 'Activity Logs' },
    { id: 'failed-records', icon: '❌', group: 'Health & Logs', title: 'Failed Syncs' },
    { id: 'retry-management', icon: '🔁', group: 'Health & Logs', title: 'Retry Queue' },
    { id: 'testing-console', icon: '🧪', group: 'Health & Logs', title: 'Test Console' },
    // Finance & Controls
    { id: 'commissions', icon: '💸', group: 'Finance & Controls', title: 'Commissions' },
    { id: 'settlements', icon: '🏦', group: 'Finance & Controls', title: 'Settlements' },
    { id: 'api-usage', icon: '📈', group: 'Finance & Controls', title: 'API Usage' },
    { id: 'analytics', icon: '📉', group: 'Finance & Controls', title: 'Analytics' },
    { id: 'permissions', icon: '👤', group: 'Finance & Controls', title: 'Permissions' },
    { id: 'audit-history', icon: '🕵️', group: 'Finance & Controls', title: 'Audit History' },
    { id: 'enable-disable', icon: '🎚️', group: 'Finance & Controls', title: 'Enable / Disable' },
    { id: 'maintenance-mode', icon: '🛠️', group: 'Finance & Controls', title: 'Maintenance' },
    { id: 'platform-overview', icon: '📄', group: 'Finance & Controls', title: 'Platform Details' },
  ];

  const piState = {
    activeScreen: 'rasviyo-connect',
    selectedPlatformId: 'plat_direct_kk',
    prefillTemplate: null,
    screenSearch: '',
    openGroups: {
      'Connect & MCP': true,
      'Overview': true,
    },
  };

  function statusBadge(status) {
    const m = STATUS_META[status] || { label: status || 'Unknown', cls: 'neutral' };
    return `<span class="badge ${m.cls}">${m.label}</span>`;
  }

  function cleanName(name) {
    return String(name ?? '').trim();
  }

  function formatAuthBadge(auth) {
    const map = {
      AUTHORIZED: { label: 'Authorized', cls: 'success' },
      PENDING_AUTHORIZATION: { label: 'Pending Approval', cls: 'warning' },
      SANDBOX_DEMO: { label: 'Sandbox / Simulated', cls: 'warning' },
      REVOKED: { label: 'Revoked', cls: 'danger' },
    };
    const m = map[auth] || { label: auth || 'Authorized', cls: 'neutral' };
    return `<span class="badge ${m.cls}">${m.label}</span>`;
  }

  function formatModeBadge(isSandbox) {
    return isSandbox
      ? '<span class="badge warning">Sandbox / Demo</span>'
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
      root.innerHTML = `<div class="card card-pad"><h3>Integrations Access Required</h3><p class="muted">${esc(e.message)}</p></div>`;
      return;
    }

    if (platforms.length > 0 && !platforms.some((p) => p.id === piState.selectedPlatformId)) {
      piState.selectedPlatformId = platforms[0].id;
    }

    const activeMeta = SCREENS.find((s) => s.id === piState.activeScreen) || SCREENS[0];
    if (activeMeta) piState.openGroups[activeMeta.group] = true;

    const groups = [...new Set(SCREENS.map((s) => s.group))];
    const q = piState.screenSearch.trim().toLowerCase();
    const isStandaloneHub = piState.activeScreen === 'rasviyo-connect' || piState.activeScreen === 'swiggy-mcp';

    root.innerHTML = `
      <div class="pi-shell">
        <aside class="pi-sidebar card">
          <div class="pi-sidebar-head">
            <div>
              <div class="pi-kicker">INTEGRATIONS</div>
              <h3 style="margin:2px 0 0;font-size:16px">Rasviyo Hub</h3>
            </div>
          </div>
          <div style="padding:10px 12px;border-bottom:1px solid var(--line)">
            <input id="piScreenFilter" placeholder="Search menu..." value="${esc(piState.screenSearch)}" style="width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:10px;font-size:12px" />
          </div>
          <div class="pi-nav-scroll">
            ${groups
              .map((grp) => {
                const items = SCREENS.filter(
                  (s) => s.group === grp && (!q || s.title.toLowerCase().includes(q) || grp.toLowerCase().includes(q))
                );
                if (items.length === 0) return '';
                const isOpen = Boolean(q || piState.openGroups[grp]);
                const gMeta = GROUP_META[grp] || { icon: '•' };
                return `
                  <div class="pi-acc-group">
                    <button type="button" class="pi-acc-btn ${isOpen ? 'open' : ''}" data-grp="${esc(grp)}">
                      <span>${gMeta.icon} ${esc(grp)}</span>
                      <span class="pi-acc-caret">${isOpen ? '▾' : '▸'}</span>
                    </button>
                    ${
                      isOpen
                        ? `<div class="pi-acc-items">
                            ${items
                              .map(
                                (s) => `
                              <button type="button" class="pi-nav-item ${piState.activeScreen === s.id ? 'active' : ''}" data-screen="${s.id}">
                                <span class="pi-ic">${s.icon}</span>
                                <span style="flex:1;text-align:left">${esc(s.title)}</span>
                                ${s.badge ? `<span class="pi-pill-mini">${esc(s.badge)}</span>` : ''}
                              </button>`
                              )
                              .join('')}
                          </div>`
                        : ''
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
          <div style="padding:10px 12px;border-top:1px solid var(--line);font-size:12px">
            <a href="http://localhost:4000/api/docs" target="_blank" rel="noopener" style="color:var(--primary);font-weight:700;text-decoration:none">API Docs (Swagger) ↗</a>
          </div>
        </aside>

        <section class="pi-main">
          ${
            isStandaloneHub
              ? ''
              : `
            <div class="pi-context-bar card" style="padding:12px 16px;margin-bottom:14px">
              <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
                <h2 style="margin:0;font-size:18px">${activeMeta.icon} ${esc(activeMeta.title)}</h2>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <select id="piPlatformPicker" style="padding:7px 10px;border:1px solid var(--line);border-radius:10px;font-weight:600;font-size:13px">
                    ${platforms
                      .map(
                        (p) =>
                          `<option value="${p.id}" ${p.id === piState.selectedPlatformId ? 'selected' : ''}>${esc(cleanName(p.name))}</option>`
                      )
                      .join('')}
                  </select>
                  <button class="btn secondary sm" id="piQuickAddBtn">+ Add</button>
                </div>
              </div>
            </div>
          `
          }
          <div id="piScreenBody"><div class="loading">Loading...</div></div>
        </section>
      </div>
    `;

    document.getElementById('piScreenFilter').oninput = (e) => {
      piState.screenSearch = e.target.value;
      renderPlatformIntegrations(root);
    };

    document.querySelectorAll('.pi-acc-btn').forEach((btn) => {
      btn.onclick = () => {
        const g = btn.dataset.grp;
        piState.openGroups[g] = !piState.openGroups[g];
        renderPlatformIntegrations(root);
      };
    });

    document.querySelectorAll('.pi-nav-item').forEach((btn) => {
      btn.onclick = () => {
        piState.activeScreen = btn.dataset.screen;
        renderPlatformIntegrations(root);
      };
    });

    const picker = document.getElementById('piPlatformPicker');
    if (picker) {
      picker.onchange = (e) => {
        piState.selectedPlatformId = e.target.value;
        renderCurrentScreen();
      };
    }

    const addBtn = document.getElementById('piQuickAddBtn');
    if (addBtn) {
      addBtn.onclick = () => {
        piState.prefillTemplate = null;
        piState.activeScreen = 'add-platform';
        renderPlatformIntegrations(root);
      };
    }

    async function renderCurrentScreen() {
      const container = document.getElementById('piScreenBody');
      if (!container) return;
      const fn = handlers[piState.activeScreen];
      if (!fn) {
        container.innerHTML = `<div class="card card-pad"><p class="muted">Screen '${esc(piState.activeScreen)}' not available.</p></div>`;
        return;
      }
      container.innerHTML = '<div class="loading">Loading...</div>';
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
        container.innerHTML = `<div class="card card-pad"><h3>Could not load screen</h3><p class="muted">${esc(e.message)}</p></div>`;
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
