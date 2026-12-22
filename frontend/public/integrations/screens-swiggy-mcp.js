/* ==================== SWIGGY MCP BUILDERS CLUB — 4 SERVERS · 62 TOOLS · POS & ADMIN STUDIO ==================== */
(function () {
  function getHelpers() {
    const kk = window.KKIntegrations || {};
    const apiFn = kk.api || window.kkApi;
    const escFn =
      kk.esc ||
      function (str) {
        return String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      };
    const toastFn = kk.toast || window.showToast || function () {};
    return { api: apiFn, esc: escFn, toast: toastFn };
  }

  const smState = {
    activeTab: 'recipes',
    selectedServerId: 'food',
    selectedStage: 'ALL',
    selectedToolName: 'get_addresses',
    toolArgsText: JSON.stringify({ page: 1 }, null, 2),
    lastCallResult: null,
    pkceFlow: null,
    overview: null,
  };

  async function renderSwiggyMcpStudio(container) {
    const { api, esc, toast } = getHelpers();
    try {
      smState.overview = await api('/connect/swiggy-mcp/overview');
    } catch (e) {
      container.innerHTML = `<div class="card card-pad"><h3>Swiggy MCP Builders Studio</h3><p class="muted">${esc(e.message)}</p></div>`;
      return;
    }

    const ov = smState.overview;
    const sess = ov.session;
    const ctx = ov.cartContext;
    const currentServer = ov.servers.find((s) => s.id === smState.selectedServerId) || ov.servers[0];

    container.innerHTML = `
      <div class="swiggy-hero-card">
        <div class="swiggy-hero-top">
          <div>
            <div class="swiggy-kicker">SWIGGY BUILDERS CLUB · OFFICIAL MCP ENGINE</div>
            <h2 style="margin:4px 0 4px;color:#fff">Swiggy MCP — Food, Instamart, Dineout &amp; Scenes</h2>
            <p style="margin:0;color:rgba(255,255,255,.9);font-size:13px">
              ${ov.totalServers} Streamable HTTP MCP Servers · ${ov.totalTools} Official Tools · OAuth 2.1 + PKCE · Programmatic <code>structuredContent</code>
            </p>
          </div>
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <span class="swiggy-status-pill ${sess.authorized ? 'live' : 'pending'}">
              ${sess.authorized ? `● OAuth Connected (${esc(sess.accessTokenMasked || 'Encrypted')})` : '○ OAuth 2.1 Token Not Connected'}
            </span>
            <a class="btn sm" style="background:#fff;color:#ea580c;border:none;text-decoration:none" href="${esc(ov.docsUrl)}" target="_blank" rel="noopener">Official Docs ↗</a>
          </div>
        </div>

        <div class="swiggy-server-grid">
          ${ov.servers
            .map(
              (srv) => `
            <button type="button" class="swiggy-server-tile ${srv.id === smState.selectedServerId ? 'active' : ''}" data-sm-srv="${esc(srv.id)}">
              <div class="row" style="justify-content:space-between;align-items:center">
                <strong>${esc(srv.name)}</strong>
                <span class="swiggy-tool-count">${srv.toolCount} tools</span>
              </div>
              <div class="swiggy-ep">${esc(srv.endpoint)}</div>
              <div class="swiggy-srv-desc">${esc(srv.tagline)}</div>
            </button>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="chips" style="margin:14px 0;flex-wrap:wrap">
        <button class="chip ${smState.activeTab === 'recipes' ? 'active' : ''}" data-smtab="recipes">1. Build Recipes (${ov.recipes.length})</button>
        <button class="chip ${smState.activeTab === 'console' ? 'active' : ''}" data-smtab="console">2. Live MCP Tool Runner (${currentServer.name})</button>
        <button class="chip ${smState.activeTab === 'cart' ? 'active' : ''}" data-smtab="cart">3. Multi-Turn Cart State</button>
        <button class="chip ${smState.activeTab === 'auth' ? 'active' : ''}" data-smtab="auth">4. OAuth 2.1 PKCE &amp; Endpoints</button>
        <button class="chip ${smState.activeTab === 'ship' ? 'active' : ''}" data-smtab="ship">5. Ship to Production &amp; Logs (${ov.recentCalls.length})</button>
      </div>

      <div id="smTabBody"></div>
    `;

    container.querySelectorAll('[data-sm-srv]').forEach((btn) => {
      btn.onclick = () => {
        smState.selectedServerId = btn.dataset.smSrv;
        smState.selectedStage = 'ALL';
        const nextSrv = ov.servers.find((s) => s.id === smState.selectedServerId) || ov.servers[0];
        if (nextSrv.tools[0]) {
          smState.selectedToolName = nextSrv.tools[0].name;
          smState.toolArgsText = JSON.stringify(nextSrv.tools[0].sampleArgs || {}, null, 2);
        }
        renderSwiggyMcpStudio(container);
      };
    });

    container.querySelectorAll('[data-smtab]').forEach((btn) => {
      btn.onclick = () => {
        smState.activeTab = btn.dataset.smtab;
        renderSwiggyMcpStudio(container);
      };
    });

    const tabBody = container.querySelector('#smTabBody');
    if (smState.activeTab === 'recipes') renderRecipesTab(tabBody, container, ov, esc);
    else if (smState.activeTab === 'console') renderConsoleTab(tabBody, container, currentServer, esc, api, toast);
    else if (smState.activeTab === 'cart') renderCartTab(tabBody, container, ctx, esc, api, toast);
    else if (smState.activeTab === 'auth') renderAuthTab(tabBody, container, sess, ov, esc, api, toast);
    else renderShipTab(tabBody, ov, esc);
  }

  function renderRecipesTab(tabBody, root, ov, esc) {
    tabBody.innerHTML = `
      <div class="grid-2" style="gap:14px">
        ${ov.recipes
          .map(
            (r) => `
          <div class="card card-pad">
            <div class="row" style="justify-content:space-between;align-items:center">
              <h3 style="margin:0;font-size:16px">${esc(r.title)}</h3>
              <span class="badge info">${esc(r.category)}</span>
            </div>
            <p class="muted" style="margin:6px 0 12px;font-size:13px">${esc(r.summary)}</p>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${r.steps
                .map(
                  (st) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--line, #e2e8f0);border-radius:8px;background:var(--surface-2, #f8fafc)">
                  <div>
                    <div style="font-size:12px"><strong>${st.step}. <code>${esc(st.tool)}</code></strong> <span class="badge" style="font-size:10px">${esc(st.serverId)}</span></div>
                    <div class="muted" style="font-size:11px">${esc(st.purpose)}</div>
                  </div>
                  <button class="btn sm secondary" data-load-step="${esc(r.id)}:${st.step}">Run →</button>
                </div>
              `
                )
                .join('')}
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    tabBody.querySelectorAll('[data-load-step]').forEach((btn) => {
      btn.onclick = () => {
        const [rid, stepNum] = btn.dataset.loadStep.split(':');
        const rec = ov.recipes.find((r) => r.id === rid);
        const st = rec?.steps.find((s) => String(s.step) === stepNum);
        if (!st) return;
        smState.selectedServerId = st.serverId;
        smState.selectedToolName = st.tool;
        smState.toolArgsText = JSON.stringify(st.sampleArgs || {}, null, 2);
        smState.activeTab = 'console';
        renderSwiggyMcpStudio(root);
      };
    });
  }

  function renderConsoleTab(tabBody, root, server, esc, api, toast) {
    const filteredTools = server.tools.filter((t) => smState.selectedStage === 'ALL' || t.stage === smState.selectedStage);
    const res = smState.lastCallResult;

    tabBody.innerHTML = `
      <div class="grid-2" style="gap:14px;align-items:start">
        <div class="card card-pad">
          <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px">
            <h3 style="margin:0">${esc(server.name)} Tools (${server.tools.length}/${server.toolCount})</h3>
            <a href="${esc(server.docsUrl)}" target="_blank" rel="noopener" style="font-size:12px">Reference ↗</a>
          </div>
          <div class="chips" style="margin-bottom:10px;flex-wrap:wrap">
            <button class="chip sm ${smState.selectedStage === 'ALL' ? 'active' : ''}" data-smstage="ALL">All</button>
            ${server.stages.map((st) => `<button class="chip sm ${smState.selectedStage === st ? 'active' : ''}" data-smstage="${esc(st)}">${esc(st)}</button>`).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:420px;overflow:auto">
            ${filteredTools
              .map(
                (t) => `
              <button type="button" class="sm-tool-item ${t.name === smState.selectedToolName ? 'active' : ''}" data-smtool="${esc(t.name)}">
                <div class="row" style="justify-content:space-between">
                  <code>${esc(t.name)}</code>
                  <span class="badge" style="font-size:10px">${esc(t.stage)}</span>
                </div>
                <div class="muted" style="font-size:11px;text-align:left;margin-top:2px">${esc(t.description)}</div>
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="card card-pad">
          <h3 style="margin:0 0 8px">Execute Streamable HTTP MCP Tool</h3>
          <p class="muted" style="font-size:12px;margin:0 0 10px">Endpoint: <code>${esc(server.endpoint)}</code> · Protocol: JSON-RPC 2.0 · Reads <code>structuredContent</code> + <code>content</code></p>
          <div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
            <button class="btn sm secondary" id="smRunInit">Run initialize</button>
            <button class="btn sm secondary" id="smRunList">Run tools/list</button>
          </div>
          <label class="field-lbl">Selected Tool</label>
          <input id="smToolName" class="input" value="${esc(smState.selectedToolName)}" />
          <label class="field-lbl" style="margin-top:8px">Arguments (JSON)</label>
          <textarea id="smToolArgs" class="input" rows="6" style="font-family:monospace;font-size:12px">${esc(smState.toolArgsText)}</textarea>
          <div class="row" style="gap:8px;margin-top:10px">
            <button class="btn primary" id="smInvokeBtn">Execute Live MCP Tool</button>
          </div>

          ${
            res
              ? `
            <div style="margin-top:14px;padding:12px;border-radius:8px;border:1px solid var(--line, #e2e8f0);background:var(--surface-2, #f8fafc)">
              <div class="row" style="justify-content:space-between;margin-bottom:8px">
                <strong>Result: <code>${esc(res.serverId)}.${esc(res.toolName)}</code></strong>
                <span class="badge ${res.ok ? 'success' : 'danger'}">${res.ok ? `OK · HTTP ${res.httpStatus}` : `${esc(res.error?.code || 'ERROR')} · HTTP ${res.httpStatus}`} (${res.latencyMs}ms)</span>
              </div>
              ${res.error ? `<div class="badge danger" style="display:block;margin-bottom:8px">${esc(res.error.message)}</div>` : ''}
              <div style="font-size:11px;font-weight:700;margin-bottom:4px">structuredContent (Programmatic Data)</div>
              <pre style="max-height:200px;overflow:auto;background:#0f172a;color:#a7f3d0;padding:10px;border-radius:6px;font-size:11px">${esc(JSON.stringify(res.structuredContent, null, 2))}</pre>
              ${
                res.content
                  ? `<div style="font-size:11px;font-weight:700;margin:8px 0 4px">content (Human Summary / MCP-UI Widgets)</div>
                     <pre style="max-height:140px;overflow:auto;background:#0f172a;color:#e2e8f0;padding:10px;border-radius:6px;font-size:11px">${esc(JSON.stringify(res.content, null, 2))}</pre>`
                  : ''
              }
            </div>
          `
              : ''
          }
        </div>
      </div>
    `;

    tabBody.querySelectorAll('[data-smstage]').forEach((b) => {
      b.onclick = () => {
        smState.selectedStage = b.dataset.smstage;
        renderSwiggyMcpStudio(root);
      };
    });

    tabBody.querySelectorAll('[data-smtool]').forEach((b) => {
      b.onclick = () => {
        const spec = server.tools.find((t) => t.name === b.dataset.smtool);
        if (!spec) return;
        smState.selectedToolName = spec.name;
        smState.toolArgsText = JSON.stringify(spec.sampleArgs || {}, null, 2);
        renderSwiggyMcpStudio(root);
      };
    });

    const runCall = async (toolName, rawArgs) => {
      try {
        const args = rawArgs !== undefined ? rawArgs : JSON.parse(tabBody.querySelector('#smToolArgs').value || '{}');
        smState.selectedToolName = toolName;
        if (rawArgs === undefined) smState.toolArgsText = JSON.stringify(args, null, 2);
        const result = await api('/connect/swiggy-mcp/invoke', {
          method: 'POST',
          body: { serverId: server.id, toolName, args },
        });
        smState.lastCallResult = result;
        toast(result.ok ? `Executed ${server.id}.${toolName}` : result.error?.message || 'MCP call failed');
        renderSwiggyMcpStudio(root);
      } catch (e) {
        toast(e.message);
      }
    };

    tabBody.querySelector('#smInvokeBtn').onclick = () => runCall(tabBody.querySelector('#smToolName').value.trim());
    tabBody.querySelector('#smRunInit').onclick = () => runCall('initialize', {});
    tabBody.querySelector('#smRunList').onclick = () => runCall('tools/list', {});
  }

  function renderCartTab(tabBody, root, ctx, esc, api, toast) {
    tabBody.innerHTML = `
      <div class="card card-pad">
        <h3>Multi-Turn Stateless MCP Cart &amp; Order State</h3>
        <p class="muted">Per Swiggy MCP Builders patterns, MCP is stateless — Rasviyo carries <code>addressId</code>, <code>restaurantId</code>, <code>cartId</code>, <code>orderId</code>, and UPI <code>paymentState</code> cleanly across turns and auto-updates from <code>structuredContent</code>.</p>
        <div class="grid-2" style="gap:12px;margin-top:12px">
          <div><label class="field-lbl">Selected Address ID</label><input id="smCtxAddr" class="input" value="${esc(ctx.selectedAddressId || '')}" placeholder="addr_..." /></div>
          <div><label class="field-lbl">Selected Restaurant ID</label><input id="smCtxRest" class="input" value="${esc(ctx.selectedRestaurantId || '')}" placeholder="rest_..." /></div>
          <div><label class="field-lbl">Active Cart ID</label><input id="smCtxCart" class="input" value="${esc(ctx.activeCartId || '')}" placeholder="cart_..." /></div>
          <div><label class="field-lbl">Active Order / Booking ID</label><input id="smCtxOrd" class="input" value="${esc(ctx.activeOrderId || ctx.activeBookingId || '')}" placeholder="ord_..." /></div>
        </div>
        <div class="row" style="gap:10px;margin-top:12px">
          <button class="btn primary sm" id="smSaveCtx">Save Cart Context</button>
          <button class="btn secondary sm" id="smClearCtx">Reset State</button>
          <span class="badge info">Payment State: ${esc(ctx.paymentState)}</span>
        </div>
      </div>
    `;
    tabBody.querySelector('#smSaveCtx').onclick = async () => {
      try {
        await api('/connect/swiggy-mcp/cart-context', {
          method: 'POST',
          body: {
            selectedAddressId: tabBody.querySelector('#smCtxAddr').value.trim() || null,
            selectedRestaurantId: tabBody.querySelector('#smCtxRest').value.trim() || null,
            activeCartId: tabBody.querySelector('#smCtxCart').value.trim() || null,
            activeOrderId: tabBody.querySelector('#smCtxOrd').value.trim() || null,
          },
        });
        toast('Cart context updated');
        renderSwiggyMcpStudio(root);
      } catch (e) {
        toast(e.message);
      }
    };
    tabBody.querySelector('#smClearCtx').onclick = async () => {
      await api('/connect/swiggy-mcp/cart-context', {
        method: 'POST',
        body: { selectedAddressId: null, selectedRestaurantId: null, activeCartId: null, activeOrderId: null, activeBookingId: null, paymentState: 'IDLE' },
      });
      toast('Cart context reset');
      renderSwiggyMcpStudio(root);
    };
  }

  function renderAuthTab(tabBody, root, sess, ov, esc, api, toast) {
    tabBody.innerHTML = `
      <div class="grid-2" style="gap:14px">
        <div class="card card-pad">
          <h3>OAuth 2.1 + PKCE Session Vault (AES-256-GCM)</h3>
          <p class="muted">No production approval required to build and test on <code>http://localhost</code>. Tokens are encrypted with AES-256-GCM on the backend and never exposed to browser JS.</p>
          <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
            <div>
              <label class="field-lbl">Environment</label>
              <select id="smEnv" class="input">
                <option value="LOCALHOST_DEV" ${sess.environment === 'LOCALHOST_DEV' ? 'selected' : ''}>Localhost Dev (Self-Serve · No Approval Needed)</option>
                <option value="PRODUCTION_ALLOWLISTED" ${sess.environment === 'PRODUCTION_ALLOWLISTED' ? 'selected' : ''}>Production (Swiggy OAuth Redirect Allowlisted)</option>
              </select>
            </div>
            <div>
              <label class="field-lbl">OAuth 2.1 Client ID</label>
              <input id="smClientId" class="input" value="${esc(sess.clientId || '')}" placeholder="your_swiggy_mcp_client_id" />
            </div>
            <div>
              <label class="field-lbl">OAuth Redirect URI</label>
              <input id="smRedirectUri" class="input" value="${esc(sess.redirectUri || `${window.location.origin}/integrations/#swiggy-mcp`)}" />
            </div>
            <div>
              <label class="field-lbl">OAuth 2.1 Access Token (Encrypted on Server)</label>
              <input id="smAccessToken" class="input" type="password" placeholder="${sess.authorized ? `Stored: ${sess.accessTokenMasked} (leave blank to keep)` : 'Paste OAuth 2.1 access token'}" />
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <button class="btn primary sm" id="smSaveSessBtn">Save Encrypted Session</button>
              <button class="btn secondary sm" id="smGenPkceBtn">Generate PKCE Challenge (S256)</button>
              ${sess.authorized ? '<button class="btn danger sm" id="smClearSessBtn">Disconnect Token</button>' : ''}
            </div>
          </div>
          ${
            smState.pkceFlow
              ? `<div style="margin-top:12px;padding:10px;border-radius:8px;background:var(--surface-2, #f8fafc);border:1px solid var(--line, #e2e8f0);font-size:12px">
                   <div><strong>PKCE S256 Challenge Generated</strong></div>
                   <div>State: <code>${esc(smState.pkceFlow.state)}</code></div>
                   <div>Challenge: <code>${esc(smState.pkceFlow.codeChallenge)}</code></div>
                   <div class="muted" style="margin-top:4px">${esc(smState.pkceFlow.authorizationNotice)}</div>
                 </div>`
              : ''
          }
        </div>

        <div class="card card-pad">
          <h3>Official MCP Endpoints (Optional Local Override)</h3>
          <p class="muted">Defaults to official Swiggy Builders Club endpoints. Override any server URL below only if testing against a local staging MCP proxy.</p>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
            ${ov.servers
              .map(
                (srv) => `
              <div>
                <label class="field-lbl">${esc(srv.name)} (${esc(srv.endpoint)})</label>
                <input class="input sm-ep-input" data-ep-srv="${esc(srv.id)}" value="${esc(sess.customEndpoints?.[srv.id] || '')}" placeholder="${esc(srv.endpoint)}" />
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    tabBody.querySelector('#smSaveSessBtn').onclick = async () => {
      const customEndpoints = {};
      tabBody.querySelectorAll('.sm-ep-input').forEach((inp) => {
        const v = inp.value.trim();
        if (v) customEndpoints[inp.dataset.epSrv] = v;
      });
      const body = {
        environment: tabBody.querySelector('#smEnv').value,
        clientId: tabBody.querySelector('#smClientId').value.trim(),
        redirectUri: tabBody.querySelector('#smRedirectUri').value.trim(),
        ...(Object.keys(customEndpoints).length ? { customEndpoints } : {}),
      };
      const tok = tabBody.querySelector('#smAccessToken').value.trim();
      if (tok) body.accessToken = tok;
      try {
        await api('/connect/swiggy-mcp/session', { method: 'POST', body });
        toast('Swiggy MCP session saved securely');
        renderSwiggyMcpStudio(root);
      } catch (e) {
        toast(e.message);
      }
    };

    tabBody.querySelector('#smGenPkceBtn').onclick = async () => {
      try {
        smState.pkceFlow = await api('/connect/swiggy-mcp/pkce', {
          method: 'POST',
          body: {
            clientId: tabBody.querySelector('#smClientId').value.trim(),
            redirectUri: tabBody.querySelector('#smRedirectUri').value.trim(),
          },
        });
        toast('Generated OAuth 2.1 PKCE challenge');
        renderSwiggyMcpStudio(root);
      } catch (e) {
        toast(e.message);
      }
    };

    const clearBtn = tabBody.querySelector('#smClearSessBtn');
    if (clearBtn) {
      clearBtn.onclick = async () => {
        await api('/connect/swiggy-mcp/session', { method: 'DELETE' });
        toast('Swiggy MCP token disconnected');
        renderSwiggyMcpStudio(root);
      };
    }
  }

  function renderShipTab(tabBody, ov, esc) {
    tabBody.innerHTML = `
      <div class="grid-2" style="gap:14px">
        <div class="card card-pad">
          <h3>Ship to Production Checklist (Swiggy Builders Club)</h3>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
            ${ov.productionChecklist
              .map(
                (c) => `
              <div style="padding:10px;border:1px solid var(--line, #e2e8f0);border-radius:8px;background:var(--surface-2, #f8fafc)">
                <div style="font-weight:700;font-size:13px">${esc(c.title)}</div>
                <div class="muted" style="font-size:12px;margin-top:2px">${esc(c.detail)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="card card-pad">
          <h3>Recent MCP JSON-RPC 2.0 Calls (${ov.recentCalls.length})</h3>
          ${
            ov.recentCalls.length === 0
              ? '<p class="muted">No Swiggy MCP calls executed yet. Use the Live MCP Tool Runner tab to invoke a tool.</p>'
              : `<div class="table-wrap"><table class="table">
                   <thead><tr><th>Tool</th><th>Status</th><th>Latency</th><th>Structured</th></tr></thead>
                   <tbody>
                     ${ov.recentCalls
                       .map(
                         (c) => `
                       <tr>
                         <td><code>${esc(c.serverId)}.${esc(c.toolName)}</code></td>
                         <td><span class="badge ${c.ok ? 'success' : 'danger'}">${c.ok ? 'OK' : `HTTP ${c.httpStatus}`}</span></td>
                         <td>${c.latencyMs}ms</td>
                         <td>${c.hasStructuredContent ? 'Yes' : 'Meta'}</td>
                       </tr>
                     `
                       )
                       .join('')}
                   </tbody>
                 </table></div>`
          }
        </div>
      </div>
    `;
  }

  window.RasviyoSwiggyMcp = { render: renderSwiggyMcpStudio };
  if (window.KKIntegrations && typeof window.KKIntegrations.registerScreens === 'function') {
    window.KKIntegrations.registerScreens({ 'swiggy-mcp': renderSwiggyMcpStudio });
  }
})();
