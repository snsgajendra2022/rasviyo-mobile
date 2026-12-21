/* ==================== PLATFORM INTEGRATIONS: SCREENS 21–35 (LOGS, RETRIES, HEALTH, FINANCE, ANALYTICS, SECURITY, TESTING, OVERVIEW) ==================== */
(function () {
  const { api, esc, money, statusBadge, cleanName, formatModeBadge, toast, registerScreens } = window.KKIntegrations;

  const ADAPTER_OPERATIONS = [
    'testConnection',
    'authenticate',
    'refreshAuthentication',
    'discoverLocations',
    'fetchRestaurants',
    'fetchBranches',
    'fetchMenus',
    'fetchFoodItems',
    'fetchPrices',
    'fetchAvailability',
    'checkServiceability',
    'validateCart',
    'requestQuote',
    'createOrder',
    'retrieveOrder',
    'cancelOrder',
    'retrieveDeliveryStatus',
    'retrievePaymentStatus',
    'retrieveRefundStatus',
    'processWebhook',
    'reconcileSettlement',
    'reportHealth',
  ];

  registerScreens({
    // SCREEN 21: INTEGRATION ACTIVITY LOGS
    async 'activity-logs'(el) {
      const logs = await api('/admin/integrations/logs');
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Integration Activity Logs (${logs.length})</h3>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Time</th><th>Level</th><th>Operation</th><th>Platform</th><th>HTTP / Latency</th><th>Message</th></tr></thead>
              <tbody>
                ${logs
                  .map(
                    (l) => `
                  <tr>
                    <td style="white-space:nowrap">${new Date(l.createdAt).toLocaleString()}</td>
                    <td><span class="badge ${l.level === 'ERROR' ? 'danger' : l.level === 'WARN' ? 'warning' : 'success'}">${esc(l.level)}</span></td>
                    <td><code>${esc(l.operation)}</code></td>
                    <td><code>${esc(l.platformId)}</code></td>
                    <td>${l.httpStatus || '—'} · ${l.latencyMs ? l.latencyMs + 'ms' : '—'}</td>
                    <td>${esc(l.message)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    // SCREEN 22: FAILED SYNCHRONIZATION RECORDS
    async 'failed-records'(el, ctx) {
      const errors = await api('/admin/integrations/errors');
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Failed Synchronization &amp; Dead-Letter Records (${errors.length})</h3>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>ID</th><th>Platform</th><th>Entity</th><th>Code</th><th>Message</th><th>Retries</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${errors
                  .map(
                    (e) => `
                  <tr>
                    <td><code>${esc(e.id)}</code></td>
                    <td><code>${esc(e.platformId)}</code></td>
                    <td>${esc(e.entityType)} · ${esc(e.entityRef)}</td>
                    <td><span class="badge danger">${esc(e.errorCode)}</span></td>
                    <td>${esc(e.message)}</td>
                    <td>${e.retryCount}/${e.maxRetries}</td>
                    <td><span class="badge ${e.status === 'RESOLVED' ? 'success' : e.status === 'DEAD_LETTER' ? 'danger' : 'warning'}">${esc(e.status)}</span></td>
                    <td>${e.status !== 'RESOLVED' ? `<button class="btn sm retry-err" data-id="${e.id}">Retry</button>` : '—'}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      el.querySelectorAll('.retry-err').forEach((b) => {
        b.onclick = async () => {
          await api(`/admin/integrations/errors/${b.dataset.id}/retry`, { method: 'POST' });
          toast('Failed record retried');
          ctx.reload();
        };
      });
    },

    // SCREEN 23: RETRY MANAGEMENT & SYNC QUEUE
    async 'retry-management'(el, ctx) {
      const jobs = await api('/admin/integrations/sync/jobs');
      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <h3 style="margin-top:0">Trigger Synchronization Job (All 11 Sync Types)</h3>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <select id="rmSyncType" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px">
              ${['FULL','INCREMENTAL','SCHEDULED','MANUAL','WEBHOOK','LOCATION','RESTAURANT','MENU','PRICE_ONLY','AVAILABILITY_ONLY','ORDER_STATUS']
                .map((t) => `<option value="${t}">${t}</option>`)
                .join('')}
            </select>
            <button class="btn sm" id="runSyncOk">Start Synchronization</button>
            <button class="btn danger sm" id="runSyncFail">Simulate Failure (Test Dead-Letter)</button>
          </div>
        </div>
        <div class="card card-pad">
          <h3 style="margin-top:0">Synchronization Jobs Queue (${jobs.length})</h3>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Job</th><th>Platform</th><th>Type</th><th>State</th><th>Processed</th><th>Summary</th><th>Controls</th></tr></thead>
              <tbody>
                ${jobs
                  .map(
                    (j) => `
                  <tr>
                    <td><code>${esc(j.id)}</code></td>
                    <td><code>${esc(j.platformId)}</code></td>
                    <td>${esc(j.syncType)} (${esc(j.trigger)})</td>
                    <td><span class="badge ${j.state === 'COMPLETED' ? 'success' : j.state === 'FAILED' ? 'danger' : 'warning'}">${esc(j.state)}</span></td>
                    <td>${j.recordsProcessed} (+${j.recordsCreated}/~${j.recordsUpdated}/!${j.recordsFailed})</td>
                    <td>${esc(j.summary || '—')}</td>
                    <td>
                      <button class="btn secondary sm j-act" data-id="${j.id}" data-act="retry">Retry</button>
                      <button class="btn secondary sm j-act" data-id="${j.id}" data-act="pause">Pause</button>
                      <button class="btn danger sm j-act" data-id="${j.id}" data-act="cancel">Cancel</button>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      const fire = async (simulateError) => {
        const job = await api('/admin/integrations/sync/trigger', {
          method: 'POST',
          body: { platformId: ctx.selectedPlatformId, syncType: document.getElementById('rmSyncType').value, simulateError },
        });
        toast(`Sync job ${job.id}: ${job.state}`);
        ctx.reload();
      };
      document.getElementById('runSyncOk').onclick = () => fire(false);
      document.getElementById('runSyncFail').onclick = () => fire(true);
      el.querySelectorAll('.j-act').forEach((b) => {
        b.onclick = async () => {
          await api(`/admin/integrations/sync/jobs/${b.dataset.id}/${b.dataset.act}`, { method: 'POST' });
          toast(`Job ${b.dataset.act} applied`);
          ctx.reload();
        };
      });
    },

    // SCREEN 24: INTEGRATION HEALTH MONITORING
    async 'health-monitoring'(el, ctx) {
      const h = await api('/admin/integrations/health');
      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <div class="row" style="margin-bottom:10px">
            <h3 style="margin:0">Rate Limiters &amp; Circuit Breakers</h3>
            <button class="btn sm" id="runHealthBtn">Run Health Check on Selected</button>
          </div>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Platform</th><th>Rate Limit / min</th><th>Used</th><th>Throttled</th><th>Consecutive Failures</th><th>Circuit</th><th>Action</th></tr></thead>
              <tbody>
                ${h.rateLimits
                  .map(
                    (rl) => `
                  <tr>
                    <td><strong>${esc(ctx.platforms.find((p) => p.id === rl.platformId)?.name || rl.platformId)}</strong></td>
                    <td>${rl.limitPerMinute}</td>
                    <td>${rl.usedThisMinute}</td>
                    <td>${rl.throttledCount}</td>
                    <td>${rl.consecutiveFailures}</td>
                    <td><span class="badge ${rl.circuitBreakerState === 'CLOSED' ? 'success' : 'danger'}">${esc(rl.circuitBreakerState)}</span></td>
                    <td><button class="btn secondary sm reset-cb" data-id="${rl.platformId}">Reset Circuit</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card card-pad">
          <h3 style="margin-top:0">Recent Health Check Probes</h3>
          ${h.checks
            .slice(0, 15)
            .map((c) => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span><code>${esc(c.platformId)}</code> · ${esc(c.message)}</span><span>${statusBadge(c.status)} · ${c.latencyMs}ms</span></div>`)
            .join('')}
        </div>
      `;
      document.getElementById('runHealthBtn').onclick = async () => {
        await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}/test`, { method: 'POST', body: { operation: 'reportHealth' } });
        toast('Health probe completed');
        ctx.reload();
      };
      el.querySelectorAll('.reset-cb').forEach((b) => {
        b.onclick = async () => {
          await api(`/admin/integrations/platforms/${b.dataset.id}/circuit/reset`, { method: 'POST' });
          toast('Circuit breaker reset to CLOSED');
          ctx.reload();
        };
      });
    },

    // SCREEN 25: PLATFORM COMMISSION CONFIGURATION
    async commissions(el, ctx) {
      const rules = await api('/admin/commissions');
      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <h3 style="margin-top:0">Commission &amp; Revenue Rules (${rules.length})</h3>
          <p class="muted">Strict precedence (Restaurant &gt; Platform &gt; City &gt; State &gt; Country) guarantees rules never stack unintentionally.</p>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Rule Name</th><th>Model</th><th>Scope</th><th>Rate</th><th>Fixed Fee</th><th>Effective From</th><th>Agreement</th></tr></thead>
              <tbody>
                ${rules
                  .map(
                    (r) => `
                  <tr>
                    <td><strong>${esc(r.name)}</strong></td>
                    <td><span class="badge info">${esc(r.revenueModel)}</span></td>
                    <td>${esc(r.scopeLevel)}: <strong>${esc(r.scopeLabel)}</strong></td>
                    <td><strong>${(r.rateBps / 100).toFixed(2)}%</strong></td>
                    <td>${money(r.fixedFeeMinor)}</td>
                    <td>${r.effectiveFrom.slice(0, 10)}</td>
                    <td><code>${esc(r.agreementRef || '—')}</code></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card card-pad">
          <h3 style="margin-top:0">Create Commission Rule</h3>
          <div class="pi-form-grid">
            <div class="field"><label>Rule Name</label><input id="cmName" placeholder="e.g. Indore Launch Rate" /></div>
            <div class="field">
              <label>Revenue Model</label>
              <select id="cmModel"><option>ORDER_COMMISSION</option><option>SUBSCRIPTION</option><option>FIXED_INTEGRATION_FEE</option><option>REFERRAL_COMMISSION</option><option>PROMOTIONAL</option></select>
            </div>
            <div class="field">
              <label>Scope Level</label>
              <select id="cmScope"><option>PLATFORM</option><option>CITY</option><option>STATE</option><option>COUNTRY</option><option>RESTAURANT</option></select>
            </div>
            <div class="field"><label>Scope ID</label><input id="cmScopeId" value="${esc(ctx.selectedPlatformId)}" /></div>
            <div class="field"><label>Scope Label</label><input id="cmScopeLbl" value="Selected Platform" /></div>
            <div class="field"><label>Rate (%)</label><input id="cmPct" type="number" step="0.1" value="12" /></div>
            <div class="field"><label>Fixed Fee (₹)</label><input id="cmFixed" type="number" value="0" /></div>
            <div class="field"><label>Agreement Reference</label><input id="cmAgr" placeholder="KK-AGR-2026" /></div>
          </div>
          <button class="btn" id="addCommBtn">Save Commission Rule</button>
        </div>
      `;
      document.getElementById('addCommBtn').onclick = async () => {
        try {
          await api('/admin/commissions', {
            method: 'POST',
            body: {
              name: document.getElementById('cmName').value,
              revenueModel: document.getElementById('cmModel').value,
              scopeLevel: document.getElementById('cmScope').value,
              scopeId: document.getElementById('cmScopeId').value,
              scopeLabel: document.getElementById('cmScopeLbl').value,
              rateBps: Math.round(Number(document.getElementById('cmPct').value) * 100),
              fixedFeeMinor: Math.round(Number(document.getElementById('cmFixed').value || 0) * 100),
              effectiveFrom: new Date().toISOString(),
              effectiveTo: null,
              agreementRef: document.getElementById('cmAgr').value || undefined,
            },
          });
          toast('Commission rule saved');
          ctx.reload();
        } catch (e) {
          toast(e.message);
        }
      };
    },

    // SCREEN 26: PLATFORM SETTLEMENT MANAGEMENT
    async settlements(el, ctx) {
      const list = await api('/admin/settlements');
      el.innerHTML = `
        <div class="card card-pad">
          <div class="row" style="margin-bottom:12px">
            <h3 style="margin:0">Platform Settlements (${list.length})</h3>
            <button class="btn sm" id="genSetBtn">Generate Settlement Batch for Selected Platform</button>
          </div>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Batch ID</th><th>Platform</th><th>Period</th><th>Orders</th><th>Gross</th><th>Commission</th><th>Net Payable</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${list
                  .map(
                    (s) => `
                  <tr>
                    <td><code>${esc(s.id)}</code></td>
                    <td><strong>${esc(s.platformName)}</strong></td>
                    <td>${esc(s.periodStart)} → ${esc(s.periodEnd)}</td>
                    <td>${s.orderCount}</td>
                    <td>${money(s.grossOrderValueMinor)}</td>
                    <td>${money(s.commissionMinor)}</td>
                    <td><strong>${money(s.netPayableMinor)}</strong></td>
                    <td><span class="badge ${s.status === 'SETTLED' ? 'success' : 'warning'}">${esc(s.status)}</span></td>
                    <td>${s.status !== 'SETTLED' ? `<button class="btn sm mark-set" data-id="${s.id}">Mark Settled</button>` : '✓ Settled'}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('genSetBtn').onclick = async () => {
        try {
          await api('/admin/settlements/generate', { method: 'POST', body: { platformId: ctx.selectedPlatformId } });
          toast('Settlement batch generated');
          ctx.reload();
        } catch (e) {
          toast(e.message);
        }
      };
      el.querySelectorAll('.mark-set').forEach((b) => {
        b.onclick = async () => {
          await api(`/admin/settlements/${b.dataset.id}/settle`, { method: 'POST' });
          toast('Settlement marked SETTLED');
          ctx.reload();
        };
      });
    },

    // SCREEN 27: API USAGE REPORTS (with CSV Export)
    async 'api-usage'(el) {
      const rep = await api('/admin/reports/analytics');
      el.innerHTML = `
        <div class="card card-pad">
          <div class="row" style="margin-bottom:12px">
            <h3 style="margin:0">Integration API Usage &amp; Availability Report</h3>
            <button class="btn secondary sm" id="dlApiCsv">Export API Usage CSV</button>
          </div>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Platform</th><th>Mode</th><th>Total Requests</th><th>Successful</th><th>Failed</th><th>Availability %</th></tr></thead>
              <tbody>
                ${rep.byPlatform
                  .map(
                    (p) => `
                  <tr>
                    <td><strong>${esc(p.platformName)}</strong></td>
                    <td>${formatModeBadge(p.isSandbox)}</td>
                    <td>${p.totalApiRequests}</td>
                    <td>${p.successfulApiRequests}</td>
                    <td>${p.failedApiRequests}</td>
                    <td><strong>${p.availabilityPct}%</strong></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('dlApiCsv').onclick = () => window.kkDownloadCsv('/admin/reports/export.csv?type=api-usage', 'api-usage.csv');
    },

    // SCREEN 28: PLATFORM PERFORMANCE ANALYTICS (with CSV Export)
    async analytics(el) {
      const rep = await api('/admin/reports/analytics');
      el.innerHTML = `
        <div class="kpi-grid" style="margin-bottom:14px">
          <div class="kpi"><span>Pending Settlements</span><strong>${money(rep.pendingSettlementsMinor)}</strong></div>
          <div class="kpi"><span>Open Sync Failures</span><strong>${rep.syncFailuresCount}</strong></div>
          <div class="kpi"><span>Referral Transactions</span><strong>${rep.referralsCount}</strong></div>
        </div>
        <div class="card card-pad" style="margin-bottom:14px">
          <div class="row" style="margin-bottom:10px">
            <h3 style="margin:0">Platform-Wise Order &amp; Revenue Performance</h3>
            <button class="btn secondary sm" id="dlOrdCsv">Export Orders CSV</button>
          </div>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Platform</th><th>Orders</th><th>GMV</th><th>Commission</th><th>Refunds</th><th>Cancellations</th></tr></thead>
              <tbody>
                ${rep.byPlatform
                  .map(
                    (p) =>
                      `<tr><td><strong>${esc(p.platformName)}</strong></td><td>${p.orders}</td><td>${money(p.grossOrderValueMinor)}</td><td>${money(p.commissionRevenueMinor)}</td><td>${money(p.refundsMinor)}</td><td>${p.cancelledOrders}</td></tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="grid">
          <div class="card card-pad">
            <h3 style="margin-top:0">City-Wise Performance</h3>
            ${rep.byCity.map((c) => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><strong>${esc(c.cityName)}</strong><span>${c.orders} orders · ${money(c.gmvMinor)}</span></div>`).join('') || '<p class="muted">No orders yet.</p>'}
          </div>
          <div class="card card-pad">
            <h3 style="margin-top:0">Restaurant-Wise Sales</h3>
            ${rep.byRestaurant.map((r) => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><strong>${esc(r.restaurantName)}</strong><span>${r.orders} orders · ${money(r.salesMinor)}</span></div>`).join('') || '<p class="muted">No orders yet.</p>'}
          </div>
        </div>
      `;
      document.getElementById('dlOrdCsv').onclick = () => window.kkDownloadCsv('/admin/reports/export.csv?type=orders', 'marketplace-orders.csv');
    },

    // SCREEN 29: INTEGRATION PERMISSIONS (15 Granular Permissions)
    async permissions(el) {
      const data = await api('/admin/permissions');
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Granular RBAC Permission Matrix (${data.allPermissions.length} Permissions)</h3>
          <p class="muted">SUPER_ADMIN holds all 15 permissions with TOTP MFA + 8-hour privileged sessions. Role permissions are enforced on every backend route.</p>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead>
                <tr><th>Permission</th>${data.matrix.map((m) => `<th>${esc(m.role)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${data.allPermissions
                  .map(
                    (perm) => `
                  <tr>
                    <td><code>${esc(perm)}</code></td>
                    ${data.matrix.map((m) => `<td>${m.permissions.includes(perm) ? '<span class="badge success">✓</span>' : '<span class="muted">—</span>'}</td>`).join('')}
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    // SCREEN 30: PLATFORM AUDIT HISTORY
    async 'audit-history'(el) {
      const logs = await api('/admin/integrations/audit');
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Immutable Platform Audit History (${logs.length})</h3>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Resource</th><th>Details</th></tr></thead>
              <tbody>
                ${logs
                  .map(
                    (a) =>
                      `<tr><td style="white-space:nowrap">${new Date(a.createdAt).toLocaleString()}</td><td>${esc(a.actorId)} (${esc(a.actorRole)})</td><td><code>${esc(a.action)}</code></td><td>${esc(a.resourceType)}:${esc(a.resourceId)}</td><td>${esc(a.details || '—')}</td></tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    // SCREEN 31: ENABLE OR DISABLE INTEGRATION
    async 'enable-disable'(el, ctx) {
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Enable or Disable Platform Integrations</h3>
          <p class="muted">Disabled platforms are immediately excluded from customer discovery, price comparison, and order routing.</p>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Platform</th><th>Status</th><th>Enabled</th><th>Action</th></tr></thead>
              <tbody>
                ${ctx.platforms
                  .map(
                    (p) => `
                  <tr>
                    <td><strong>${esc(p.name)}</strong></td>
                    <td>${statusBadge(p.status)}</td>
                    <td>${p.enabled ? 'Enabled' : 'Disabled'}</td>
                    <td><button class="btn ${p.enabled ? 'danger' : ''} sm tog-en" data-id="${p.id}" data-next="${!p.enabled}">${p.enabled ? 'Disable Platform' : 'Enable Platform'}</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      el.querySelectorAll('.tog-en').forEach((b) => {
        b.onclick = async () => {
          await api(`/admin/integrations/platforms/${b.dataset.id}`, { method: 'PATCH', body: { enabled: b.dataset.next === 'true' } });
          toast('Platform availability updated');
          ctx.reload();
        };
      });
    },

    // SCREEN 32: PLATFORM MAINTENANCE MODE
    async 'maintenance-mode'(el, ctx) {
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Platform Maintenance Mode</h3>
          <p class="muted">Placing a platform into Maintenance Mode pauses new order routing and displays the Maintenance badge without revoking credentials.</p>
          <div class="pi-table-wrap">
            <table class="pi-table">
              <thead><tr><th>Platform</th><th>Status</th><th>Maintenance</th><th>Toggle</th></tr></thead>
              <tbody>
                ${ctx.platforms
                  .map(
                    (p) => `
                  <tr>
                    <td><strong>${esc(p.name)}</strong></td>
                    <td>${statusBadge(p.status)}</td>
                    <td>${p.maintenanceMode ? '<span class="badge warning">UNDER MAINTENANCE</span>' : 'Normal'}</td>
                    <td><button class="btn secondary sm tog-mt" data-id="${p.id}" data-next="${!p.maintenanceMode}">${p.maintenanceMode ? 'Exit Maintenance' : 'Enter Maintenance'}</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      el.querySelectorAll('.tog-mt').forEach((b) => {
        b.onclick = async () => {
          await api(`/admin/integrations/platforms/${b.dataset.id}`, {
            method: 'PATCH',
            body: { maintenanceMode: b.dataset.next === 'true', maintenanceMessage: 'Scheduled Super Admin maintenance window' },
          });
          toast('Maintenance mode updated');
          ctx.reload();
        };
      });
    },

    // SCREEN 33: INTEGRATION TESTING CONSOLE
    async 'testing-console'(el, ctx) {
      const detail = await api(`/admin/integrations/platforms/${ctx.selectedPlatformId}`);
      const supported = new Set(detail.adapterManifest.supportedOperations);
      el.innerHTML = `
        <div class="card card-pad">
          <h3 style="margin-top:0">Integration Testing Console — ${esc(detail.platform.name)}</h3>
          <p class="muted">Execute any of the 22 standardized adapter operations. Unsupported capabilities return a real controlled <code>422 UNSUPPORTED_CAPABILITY</code> error — never fake success.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px">
            <select id="tcOp" style="padding:9px 12px;border:1px solid var(--line);border-radius:10px;min-width:260px">
              ${ADAPTER_OPERATIONS.map(
                (op) => `<option value="${op}">${op} ${supported.has(op) ? '✓ supported' : '✗ unsupported (will return 422)'}</option>`
              ).join('')}
            </select>
            <button class="btn" id="tcRunBtn">Execute Adapter Operation</button>
          </div>
          <pre id="tcOut" class="pi-pre">Select an operation and click Execute to inspect live adapter telemetry.</pre>
        </div>
      `;
      document.getElementById('tcRunBtn').onclick = async () => {
        const out = document.getElementById('tcOut');
        out.textContent = 'Running...';
        try {
          const res = await api(`/admin/integrations/platforms/${detail.platform.id}/test`, {
            method: 'POST',
            body: { operation: document.getElementById('tcOp').value },
          });
          out.textContent = JSON.stringify(res, null, 2);
          toast('Operation executed');
        } catch (e) {
          out.textContent = `CONTROLLED ERROR:\n${e.message}`;
          toast(e.message);
        }
      };
    },

    // SCREEN 34: INTEGRATION ERROR DASHBOARD
    async 'error-dashboard'(el, ctx) {
      const errors = await api('/admin/integrations/errors');
      const open = errors.filter((e) => e.status === 'OPEN').length;
      const dlq = errors.filter((e) => e.status === 'DEAD_LETTER').length;
      const resolved = errors.filter((e) => e.status === 'RESOLVED').length;
      el.innerHTML = `
        <div class="kpi-grid" style="margin-bottom:14px">
          <div class="kpi"><span>Total Errors</span><strong>${errors.length}</strong></div>
          <div class="kpi"><span>Open</span><strong>${open}</strong></div>
          <div class="kpi"><span>Dead-Letter Queue</span><strong>${dlq}</strong></div>
          <div class="kpi"><span>Resolved</span><strong>${resolved}</strong></div>
        </div>
        <div class="card card-pad">
          <div class="row" style="margin-bottom:10px">
            <h3 style="margin:0">Error Breakdown by Platform &amp; Code</h3>
            <button class="btn secondary sm" id="goFailed">Open Retry Queue →</button>
          </div>
          ${errors
            .map(
              (e) =>
                `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><div><strong>${esc(e.errorCode)}</strong> · <code>${esc(e.platformId)}</code><div class="muted" style="font-size:12px">${esc(e.message)}</div></div><span class="badge ${e.status === 'RESOLVED' ? 'success' : 'danger'}">${esc(e.status)}</span></div>`
            )
            .join('') || '<p class="muted">Zero integration errors recorded.</p>'}
        </div>
      `;
      document.getElementById('goFailed').onclick = () => ctx.navigate('failed-records');
    },

    // SCREEN 35: PLATFORM DETAILS AND CONFIGURATION OVERVIEW
    async 'platform-overview'(el, ctx) {
      const [d, cat] = await Promise.all([
        api(`/admin/integrations/platforms/${ctx.selectedPlatformId}`),
        api('/admin/master/catalog'),
      ]);
      const p = d.platform;
      const platformOffers = (cat.offers || []).filter((o) => o.platformId === p.id);
      const itemMap = new Map((cat.foodItems || []).map((fi) => [fi.id, fi]));

      el.innerHTML = `
        <div class="card card-pad" style="margin-bottom:14px">
          <div class="row">
            <div>
              <h3 style="margin:0">${esc(p.name)} (${esc(p.code)})</h3>
              <p class="muted" style="margin:4px 0">${esc(p.organization)} · Owner: ${esc(p.ownerName)} · ${esc(p.supportEmail)}</p>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              ${statusBadge(p.status)} ${formatModeBadge(p.isSandbox)}
              <button class="btn sm" id="ovSyncNow">Sync All Products</button>
            </div>
          </div>
          <p style="margin:10px 0">${esc(p.description)}</p>
          <div class="chips">
            ${p.orderingModels.map((m) => `<span class="badge info">${esc(m)}</span>`).join('')}
            <span class="badge neutral">Adapter: ${esc(d.adapterManifest.adapterKey)}</span>
            <span class="badge neutral">Delivery Owner: ${esc(d.adapterManifest.defaultDeliveryOwner)}</span>
            <span class="badge neutral">Live GPS: ${d.adapterManifest.providesLiveGps ? 'Yes' : 'No (Honest Status Only)'}</span>
            <span class="badge success">${platformOffers.length} Synced Products</span>
          </div>
        </div>

        <div class="card card-pad" style="margin-bottom:14px">
          <div class="row" style="margin-bottom:12px">
            <div>
              <h4 style="margin:0">Synced Products &amp; Live Menu Catalog (${platformOffers.length})</h4>
              <p class="muted" style="margin:2px 0 0">Products automatically synchronized from ${esc(p.name)} into Rasviyo.</p>
            </div>
          </div>
          ${
            platformOffers.length
              ? `<div class="pi-table-wrap">
                  <table class="pi-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Diet</th>
                        <th>Base Price</th>
                        <th>Live Price</th>
                        <th>Delivery</th>
                        <th>ETA</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${platformOffers
                        .map((o) => {
                          const item = itemMap.get(o.foodItemId);
                          const img = item?.image || '';
                          return `
                            <tr>
                              <td>
                                <div style="display:flex;align-items:center;gap:10px">
                                  ${img ? `<img src="${esc(img)}" alt="" style="width:42px;height:42px;border-radius:8px;object-fit:cover;flex-shrink:0" />` : ''}
                                  <div>
                                    <strong>${esc(item?.name || o.externalFoodItemId)}</strong>
                                    <div class="muted" style="font-size:11.5px">${esc(item?.description || o.externalFoodItemId)}</div>
                                  </div>
                                </div>
                              </td>
                              <td><span class="badge ${item?.dietLabel === 'VEG' ? 'success' : 'danger'}">${esc(item?.dietLabel || 'VEG')}</span></td>
                              <td><span class="muted" style="text-decoration:line-through">${money(o.basePriceMinor)}</span></td>
                              <td><strong>${money(o.discountedPriceMinor)}</strong>${o.applicableOfferText ? `<div class="muted" style="font-size:11px;color:#059669">${esc(o.applicableOfferText)}</div>` : ''}</td>
                              <td>${money(o.deliveryChargeMinor)}</td>
                              <td>${o.estimatedDeliveryMinutes || 25} min</td>
                              <td><span class="badge ${o.available ? 'success' : 'danger'}">${o.available ? 'Live &amp; Available' : 'Out of Stock'}</span></td>
                            </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : `<p class="muted" style="margin:0">No products synced yet. Click <strong>Sync All Products</strong> above to import the full catalog.</p>`
          }
        </div>

        <div class="grid">
          <div class="card card-pad">
            <h4 style="margin-top:0">API &amp; Webhook Summary</h4>
            <p class="muted">Base URL: <code>${esc(d.apiConfig?.baseUrl || '—')}</code></p>
            <p class="muted">Auth Method: <strong>${esc(d.apiConfig?.authMethod || '—')}</strong></p>
            <p class="muted">Rate Limit: ${d.apiConfig?.rateLimitPerMinute ?? 0}/min · Timeout: ${d.apiConfig?.timeoutMs ?? 0}ms</p>
            <p class="muted">Webhook: <code>${esc(d.webhook?.webhookUrl || '—')}</code></p>
            <p class="muted">Credentials in Vault: <strong>${d.credentials.length}</strong> (encrypted AES-256-GCM)</p>
          </div>
          <div class="card card-pad">
            <h4 style="margin-top:0">Coverage &amp; Capabilities</h4>
            <p class="muted">Cities: <strong>${d.locationMapping?.cityIds?.length ?? 0}</strong> · PINs: <strong>${d.locationMapping?.pinCodes?.length ?? 0}</strong></p>
            <div class="chips">${p.capabilities.map((c) => `<span class="badge neutral">${esc(c)}</span>`).join('')}</div>
          </div>
        </div>
      `;

      const syncBtn = el.querySelector('#ovSyncNow');
      if (syncBtn) {
        syncBtn.onclick = async () => {
          syncBtn.disabled = true;
          syncBtn.textContent = 'Syncing Products...';
          try {
            const job = await api('/admin/integrations/sync/trigger', {
              method: 'POST',
              body: { platformId: p.id, syncType: 'FULL' },
            });
            toast(`Synced ${p.name}: ${job.summary || 'Completed'}`);
            ctx.reload();
          } catch (e) {
            toast(e.message || 'Sync failed');
            syncBtn.disabled = false;
            syncBtn.textContent = 'Sync All Products';
          }
        };
      }
    },
  });
})();
