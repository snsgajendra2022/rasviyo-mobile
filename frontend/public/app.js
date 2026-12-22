const API_BASE = 'http://localhost:4000/api/v1';

const state = {
  view: 'discover',
  search: '',
  cuisine: 'All',
  vegOnly: false,
  token: localStorage.getItem('kk_token') || null,
  user: null,
  cart: null,
  outlets: [],
};

function formatINR(minor) {
  const neg = minor < 0;
  const abs = Math.abs(Math.round(minor));
  const rs = Math.floor(abs / 100).toLocaleString('en-IN');
  const p = abs % 100;
  return `${neg ? '−' : ''}₹${rs}${p ? '.' + String(p).padStart(2, '0') : ''}`;
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 3200);
}

function showAppShell() {
  document.getElementById('authGate').classList.add('hidden');
  document.querySelectorAll('.app-shell').forEach((el) => el.classList.remove('hidden'));
}

function showAuthGate() {
  document.querySelectorAll('.app-shell').forEach((el) => el.classList.add('hidden'));
  const gate = document.getElementById('authGate');
  gate.classList.remove('hidden');
  const pwStep = document.getElementById('passwordFormStep');
  const mfaStep = document.getElementById('mfaFormStep');
  if (pwStep && mfaStep) {
    pwStep.style.display = 'block';
    mfaStep.style.display = 'none';
  }
}

async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (opts.user) {
    headers['x-demo-user-id'] = opts.user;
  } else if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  } else {
    headers['x-demo-user-id'] = 'u_cust_1';
  }
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(json?.error?.message || `HTTP ${res.status}`);
    error.code = json?.error?.code;
    error.details = json?.error?.details;
    error.requestId = json?.error?.requestId;
    error.retryable = json?.error?.retryable;
    throw error;
  }
  return json.data;
}

function openModal(html) {
  const root = document.getElementById('modalRoot');
  const panel = document.getElementById('modalPanel');
  panel.innerHTML = html;
  root.classList.remove('hidden');
  root.setAttribute('aria-hidden', 'false');
}

function closeModal() {
  const root = document.getElementById('modalRoot');
  root.classList.add('hidden');
  root.setAttribute('aria-hidden', 'true');
}

document.getElementById('modalRoot').addEventListener('click', (e) => {
  if (e.target.id === 'modalRoot') closeModal();
});

async function refreshHeaderState() {
  try {
    const [me, cart] = await Promise.all([api('/me'), api('/cart')]);
    state.user = me;
    state.cart = cart;
    const count = (cart?.lines || []).reduce((s, l) => s + l.quantity, 0);
    document.getElementById('cartCount').textContent = String(count);
    const loginBtn = document.getElementById('loginTrigger');
    const roles = me?.roles || [];
    const isStaff = roles.some((role) => ['PARTNER_OWNER', 'PARTNER_MANAGER', 'PARTNER_KITCHEN'].includes(role));
    const isSuperAdmin = roles.includes('SUPER_ADMIN');
    const isAdmin = roles.includes('OPS_ADMIN') || isSuperAdmin;
    document.querySelectorAll('.staff-nav').forEach((el) => { el.hidden = !isStaff; });
    document.querySelectorAll('.admin-nav').forEach((el) => { el.hidden = !isAdmin; });
    loginBtn.textContent = state.token ? `${me.name.split(' ')[0]} · Sign out` : 'Sign in (OTP)';
    loginBtn.classList.toggle('signed-in', Boolean(state.token));
    const roleLabel = isSuperAdmin ? 'Super Admin' : isAdmin ? 'Ops Admin' : isStaff ? 'Partner' : 'Customer';
    loginBtn.setAttribute('aria-label', state.token ? `${me.name}, ${roleLabel}. Sign out` : 'Sign in with mobile OTP');
    if ((state.view === 'ops' || state.view === 'integrations' || state.view === 'connected-restaurants' || state.view === 'users' || state.view === 'live-ops-map') && !isAdmin) state.view = 'discover';
    if (state.view === 'partner' && !isStaff && !isAdmin) state.view = 'discover';
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === state.view));
  } catch {
    // offline handled on render
  }
}

/* ==================== INLINE AUTH CARD (NO POPUP MODAL) ==================== */
let pendingMfaChallengeId = null;
let pendingOtpChallengeId = null;

function handleAuthButtonClick() {
  if (state.token) {
    state.token = null;
    state.user = null;
    localStorage.removeItem('kk_token');
    api('/auth/logout', { method: 'POST' }).catch(() => {});
    showToast('Signed out of Rasviyo');
    showAuthGate();
    return;
  }
  showAuthGate();
}

function openLoginModal() {
  showAuthGate();
  const ident = document.getElementById('loginIdent');
  if (ident) ident.focus();
}

function initInlineAuth() {
  const finishAuth = (res) => {
    state.token = res.accessToken;
    state.user = res.user;
    localStorage.setItem('kk_token', res.accessToken);
    showAppShell();
    showToast(`Welcome to Rasviyo, ${res.user.name}!`);
    refreshHeaderState();
    render();
  };

  // Segmented tabs inside div#authGate > div.auth-card
  document.querySelectorAll('#inlineAuthCard .auth-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#inlineAuthCard .auth-tab').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      const tab = btn.dataset.tab;
      document.getElementById('tabLogin').style.display = tab === 'login' ? 'block' : 'none';
      document.getElementById('tabOtp').style.display = tab === 'otp' ? 'block' : 'none';
      document.getElementById('tabRegister').style.display = tab === 'register' ? 'block' : 'none';
    });
  });

  // Password show/hide toggle
  const toggleBtn = document.getElementById('togglePassBtn');
  const passInput = document.getElementById('loginPass');
  if (toggleBtn && passInput) {
    toggleBtn.addEventListener('click', () => {
      const showing = passInput.type === 'text';
      passInput.type = showing ? 'password' : 'text';
      toggleBtn.textContent = showing ? 'Show' : 'Hide';
    });
  }

  // Quick Demo Account pills
  document.querySelectorAll('#inlineAuthCard .quick-fill').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('loginIdent').value = btn.dataset.e;
      document.getElementById('loginPass').value = btn.dataset.p;
      if (!btn.dataset.p) document.getElementById('loginPass').focus();
    });
  });

  // Password Login
  const submitPasswordLogin = async () => {
    try {
      const res = await api('/auth/login', {
        method: 'POST',
        body: {
          identifier: document.getElementById('loginIdent').value.trim(),
          password: document.getElementById('loginPass').value,
        },
      });
      if (res.mfaRequired) {
        pendingMfaChallengeId = res.challengeId;
        document.getElementById('mfaHint').textContent =
          res.message || 'Enter the 6-digit code from your authenticator app.';
        document.getElementById('passwordFormStep').style.display = 'none';
        document.getElementById('mfaFormStep').style.display = 'block';
        document.getElementById('mfaCode').value = '';
        document.getElementById('mfaCode').focus();
        return;
      }
      finishAuth(res);
    } catch (e) {
      showToast(e.message);
    }
  };

  document.getElementById('doLoginBtn').addEventListener('click', submitPasswordLogin);
  document.getElementById('loginPass').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitPasswordLogin();
  });

  // Inline MFA Verification
  document.getElementById('doMfaBtn').addEventListener('click', async () => {
    try {
      const res = await api('/auth/mfa/verify', {
        method: 'POST',
        body: {
          challengeId: pendingMfaChallengeId,
          code: document.getElementById('mfaCode').value.trim(),
        },
      });
      finishAuth(res);
    } catch (e) {
      showToast(e.message);
    }
  });

  document.getElementById('mfaBackBtn').addEventListener('click', () => {
    document.getElementById('mfaFormStep').style.display = 'none';
    document.getElementById('passwordFormStep').style.display = 'block';
  });

  // Mobile / Email OTP
  const sendOtpBtn = document.getElementById('sendOtpBtn');
  sendOtpBtn.addEventListener('click', async () => {
    const origText = sendOtpBtn.textContent;
    sendOtpBtn.disabled = true;
    sendOtpBtn.textContent = 'Sending OTP...';
    try {
      const target = document.getElementById('loginPhone').value.trim();
      const res = await api('/auth/otp/request', {
        method: 'POST',
        body: target.includes('@') ? { email: target } : { phone: target },
      });
      pendingOtpChallengeId = res.challengeId;
      document.getElementById('otpHint').textContent =
        res.channel === 'EMAIL'
          ? `OTP emailed to ${res.emailMasked}. Check Inbox, All Mail, Sent, or Spam.`
          : res.sandboxHint || 'OTP sent (demo code: 123456)';
      document.getElementById('loginCode').value = res.channel === 'EMAIL' ? '' : '123456';
      document.getElementById('otpStep1').style.display = 'none';
      document.getElementById('otpStep2').style.display = 'block';
      document.getElementById('loginCode').focus();
    } catch (e) {
      showToast(e.message);
    } finally {
      sendOtpBtn.disabled = false;
      sendOtpBtn.textContent = origText;
    }
  });

  document.getElementById('verifyOtpBtn').addEventListener('click', async () => {
    try {
      const res = await api('/auth/otp/verify', {
        method: 'POST',
        body: {
          challengeId: pendingOtpChallengeId,
          code: document.getElementById('loginCode').value.trim(),
        },
      });
      finishAuth(res);
    } catch (e) {
      showToast(e.message);
    }
  });

  document.getElementById('otpBackBtn').addEventListener('click', () => {
    document.getElementById('otpStep2').style.display = 'none';
    document.getElementById('otpStep1').style.display = 'block';
  });

  // Create Account
  document.getElementById('doRegisterBtn').addEventListener('click', async () => {
    try {
      const res = await api('/auth/register', {
        method: 'POST',
        body: {
          name: document.getElementById('regName').value.trim(),
          email: document.getElementById('regEmail').value.trim(),
          phone: document.getElementById('regPhone').value.trim(),
          password: document.getElementById('regPass').value,
          role: document.getElementById('regRole').value,
        },
      });
      finishAuth(res);
    } catch (e) {
      showToast(e.message);
    }
  });
}

/* ==================== DIGITAL INDIA ANIMATED NETWORK CANVAS ==================== */
function initDigitalIndiaBackground() {
  const canvas = document.getElementById('digitalIndiaCanvas');
  const gate = document.getElementById('authGate');
  if (!canvas || !gate) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hubs = [
    { label: 'Delhi NCR', x: 0.24, y: 0.22, color: '#FF7A2F' },
    { label: 'Jaipur', x: 0.14, y: 0.34, color: '#F59E0B' },
    { label: 'Gwalior', x: 0.28, y: 0.36, color: '#FF7A2F' },
    { label: 'Lucknow', x: 0.39, y: 0.31, color: '#FFFFFF' },
    { label: 'Indore', x: 0.22, y: 0.52, color: '#F59E0B' },
    { label: 'Mumbai', x: 0.12, y: 0.64, color: '#FF7A2F' },
    { label: 'Pune', x: 0.18, y: 0.72, color: '#FFFFFF' },
    { label: 'Hyderabad', x: 0.33, y: 0.69, color: '#22C55E' },
    { label: 'Bengaluru', x: 0.27, y: 0.84, color: '#22C55E' },
    { label: 'Chennai', x: 0.41, y: 0.83, color: '#10B981' },
    { label: 'Kolkata', x: 0.52, y: 0.48, color: '#FDE68A' },
    { label: 'Ahmedabad', x: 0.09, y: 0.49, color: '#FF7A2F' },
  ];

  const links = [
    [0, 1], [0, 2], [0, 3], [1, 11], [2, 4], [2, 3], [3, 10],
    [4, 5], [4, 7], [11, 5], [5, 6], [6, 8], [7, 8], [7, 9],
    [8, 9], [7, 10], [2, 10],
  ];

  const packets = links.map((pair, idx) => ({
    a: pair[0],
    b: pair[1],
    t: (idx * 0.19) % 1,
    speed: 0.0022 + (idx % 4) * 0.00065,
    color: idx % 3 === 0 ? '#FF8A3D' : idx % 3 === 1 ? '#FFFFFF' : '#34D399',
  }));

  const stars = Array.from({ length: 42 }, (_, i) => ({
    x: ((i * 73) % 97) / 97,
    y: ((i * 41) % 89) / 89,
    r: 0.8 + (i % 3) * 0.55,
    phase: i * 0.7,
  }));

  let w = 0;
  let h = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  let frame = 0;
  const draw = () => {
    if (!gate.classList.contains('hidden')) {
      frame += 1;
      ctx.clearRect(0, 0, w, h);

      // Ambient twinkling stars
      for (const s of stars) {
        const alpha = 0.16 + 0.22 * Math.sin(frame * 0.02 + s.phase);
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Network links
      for (const [ia, ib] of links) {
        const a = hubs[ia];
        const b = hubs[ib];
        const ax = a.x * w;
        const ay = a.y * h;
        const bx = b.x * w;
        const by = b.y * h;
        const cx = (ax + bx) / 2;
        const cy = (ay + by) / 2 - 22;

        const grad = ctx.createLinearGradient(ax, ay, bx, by);
        grad.addColorStop(0, 'rgba(233, 81, 32, 0.20)');
        grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)');
        grad.addColorStop(1, 'rgba(34, 197, 94, 0.20)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(cx, cy, bx, by);
        ctx.stroke();
      }

      // Animated data packets travelling across Digital India hubs
      if (!prefersReduced) {
        for (const p of packets) {
          p.t = (p.t + p.speed) % 1;
          const a = hubs[p.a];
          const b = hubs[p.b];
          const ax = a.x * w;
          const ay = a.y * h;
          const bx = b.x * w;
          const by = b.y * h;
          const cx = (ax + bx) / 2;
          const cy = (ay + by) / 2 - 22;
          const mt = 1 - p.t;
          const px = mt * mt * ax + 2 * mt * p.t * cx + p.t * p.t * bx;
          const py = mt * mt * ay + 2 * mt * p.t * cy + p.t * p.t * by;

          ctx.shadowColor = p.color;
          ctx.shadowBlur = 10;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(px, py, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      // Glowing city hubs
      for (let i = 0; i < hubs.length; i++) {
        const hub = hubs[i];
        const hx = hub.x * w;
        const hy = hub.y * h;
        const pulse = (Math.sin(frame * 0.04 + i) + 1) * 0.5;

        ctx.strokeStyle = hub.color === '#22C55E'
          ? `rgba(34, 197, 94, ${(0.14 + pulse * 0.22).toFixed(3)})`
          : `rgba(255, 138, 61, ${(0.14 + pulse * 0.24).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(hx, hy, 7 + pulse * 7, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = hub.color;
        ctx.beginPath();
        ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
        ctx.fill();

        if (w >= 960) {
          ctx.font = '600 10.5px Inter, sans-serif';
          ctx.fillStyle = 'rgba(226, 232, 240, 0.58)';
          ctx.fillText(hub.label, hx + 10, hy + 3.5);
        }
      }
    }
    if (!prefersReduced) requestAnimationFrame(draw);
  };
  draw();
}

/* ==================== ADD NEW PLATFORM / CONNECTOR MODAL ==================== */
function openAddPlatformModal(outlets) {
  openModal(`
    <div class="row" style="margin-bottom:12px">
      <h2 style="margin:0">Connect a New Platform / Portal</h2>
      <button class="btn secondary sm" id="closeM">Close</button>
    </div>
    <p class="muted" style="margin-bottom:16px">
      Link a Rasviyo POS, an independent restaurant website (e.g. WooCommerce / merchant API), or an authorized external food network (e.g. ONDC). Internal/private hosts are blocked for SSRF safety.
    </p>
    <div class="field">
      <label>Target Outlet</label>
      <select id="connOutlet">
        ${outlets.map((o) => `<option value="${o.id}">${o.name} (${o.city})</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label>Platform / Connector Class</label>
      <select id="connClass">
        <option value="FIRST_PARTY_POS">First-Party Rasviyo POS / KOT</option>
        <option value="INDEPENDENT_WEBSITE">Independent Restaurant Website (Official API / Plugin)</option>
        <option value="THIRD_PARTY_PLATFORM">Authorized Third-Party Platform / Network (e.g. ONDC)</option>
      </select>
    </div>
    <div class="field">
      <label>Platform Name</label>
      <input id="connName" placeholder="e.g. Petpooja POS / WooCommerce Store / ONDC Seller" />
    </div>
    <div class="field">
      <label>Authorized HTTPS Endpoint URL</label>
      <input id="connUrl" placeholder="https://api.yourrestaurant.in/v1/webhook" />
    </div>
    <div class="field">
      <label>Approved Capabilities</label>
      <div class="checkbox-grid">
        <label class="checkbox-item"><input type="checkbox" value="catalog_read" checked /> Catalog Sync</label>
        <label class="checkbox-item"><input type="checkbox" value="availability_read" checked /> Live Stock</label>
        <label class="checkbox-item"><input type="checkbox" value="order_create" checked /> Food Orders</label>
        <label class="checkbox-item"><input type="checkbox" value="reservation_create" /> Table Bookings</label>
      </div>
    </div>
    <button class="btn" id="saveConnBtn" style="width:100%">Verify &amp; Link Platform</button>
  `);

  document.getElementById('closeM').onclick = closeModal;
  document.getElementById('saveConnBtn').onclick = async () => {
    const outletId = document.getElementById('connOutlet').value;
    const connectorClass = document.getElementById('connClass').value;
    const providerName = document.getElementById('connName').value.trim();
    const endpointUrl = document.getElementById('connUrl').value.trim();
    const capabilities = Array.from(document.querySelectorAll('.checkbox-item input:checked')).map((el) => el.value);

    if (!providerName || !endpointUrl) {
      showToast('Enter platform name and HTTPS endpoint URL');
      return;
    }
    try {
      const providerKey = providerName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await api('/partner/integrations/connections', {
        method: 'POST',
        user: 'u_partner_1',
        body: { outletId, providerKey, providerName, connectorClass, endpointUrl, capabilities },
      });
      closeModal();
      showToast(`Connected ${providerName}! Activate it in Ops & Platforms.`);
      render();
    } catch (e) {
      showToast(e.message);
    }
  };
}

/* ==================== RESTAURANT MENU MODAL ==================== */
async function openMenuModal(outletId) {
  try {
    const outlet = await api(`/restaurants/${outletId}`);
    openModal(`
      <div class="row" style="margin-bottom:10px">
        <div>
          <h2 style="margin:0">${outlet.name}</h2>
          <p class="muted">${outlet.cuisines.join(' · ')} · FSSAI ${outlet.fssaiLicense} · ${outlet.hoursLabel}</p>
        </div>
        <button class="btn secondary sm" id="closeM">Close</button>
      </div>
      <div style="margin-bottom:14px"><span class="badge">${outlet.sourceLabel}</span></div>
      ${outlet.menu
        .map(
          (item) => `
        <div class="menu-row">
          <div style="flex:1">
            <span class="badge ${item.dietLabel === 'VEG' ? 'success' : 'error'}">${item.dietLabel}</span>
            <div style="font-weight:800;margin-top:4px">${item.name}</div>
            <div class="muted">${item.description}</div>
            <div style="font-weight:800;color:var(--primary);margin-top:6px">${formatINR(item.priceMinor)}</div>
          </div>
          <div style="text-align:center">
            <img src="${item.image}" alt="${item.name}" />
            <div style="margin-top:6px">
              <button class="btn sm add-item-btn" data-item='${JSON.stringify({
                id: item.id,
                variantId: item.variants?.[0]?.id,
                requiredOpt: item.modifierGroups?.find((g) => g.required)?.options?.[0]?.id,
              })}' ${!item.available ? 'disabled' : ''}>
                ${item.available ? '+ Add' : 'Out'}
              </button>
            </div>
          </div>
        </div>`
        )
        .join('')}
    `);
    document.getElementById('closeM').onclick = closeModal;
    document.querySelectorAll('.add-item-btn').forEach((btn) => {
      btn.onclick = async () => {
        const info = JSON.parse(btn.dataset.item);
        const body = {
          itemId: info.id,
          quantity: 1,
          variantId: info.variantId,
          modifierOptionIds: info.requiredOpt ? [info.requiredOpt] : [],
        };
        try {
          await api('/cart/items', { method: 'POST', body });
          showToast('Added to cart');
          refreshHeaderState();
        } catch (e) {
          if (e.message.includes('Replace cart')) {
            await api('/cart/items', { method: 'POST', body: { ...body, replaceExisting: true } });
            showToast('Replaced cart & added item');
            refreshHeaderState();
          } else {
            showToast(e.message);
          }
        }
      };
    });
  } catch (e) {
    showToast(e.message);
  }
}

/* ==================== CART & CHECKOUT MODAL ==================== */
async function openCartModal() {
  try {
    const cart = await api('/cart');
    state.cart = cart;
    if (!cart.lines || cart.lines.length === 0) {
      openModal(`
        <div class="row"><h2 style="margin:0">Your Cart</h2><button class="btn secondary sm" id="closeM">Close</button></div>
        <p class="muted" style="padding:28px 0">Your cart is empty. Browse restaurants to add items.</p>
      `);
      document.getElementById('closeM').onclick = closeModal;
      return;
    }

    const quote = await api('/checkout/quotes', {
      method: 'POST',
      body: { addressId: cart.addressId || 'addr_1', fulfillmentMode: 'DELIVERY', paymentMethod: 'UPI' },
    });

    openModal(`
      <div class="row" style="margin-bottom:12px">
        <div><h2 style="margin:0">Review &amp; Checkout</h2><p class="muted">${cart.outletName}</p></div>
        <button class="btn secondary sm" id="closeM">Close</button>
      </div>
      ${cart.lines
        .map(
          (l) => `
        <div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)">
          <div><strong>${l.quantity}× ${l.name}</strong></div>
          <div>${formatINR(l.lineTotalMinor)}</div>
        </div>`
        )
        .join('')}
      <div style="margin:14px 0;padding:12px;background:var(--canvas);border-radius:12px">
        ${quote.components
          .map(
            (c) => `<div class="row" style="padding:4px 0"><span class="muted">${c.label}</span><span>${formatINR(c.amountMinor)}</span></div>`
          )
          .join('')}
        <div class="row" style="padding-top:10px;margin-top:6px;border-top:1px solid var(--line)">
          <strong>Total Payable</strong>
          <strong style="color:var(--primary);font-size:18px">${formatINR(quote.totalMinor)}</strong>
        </div>
      </div>
      <div class="field">
        <label>Payment Method</label>
        <select id="payMethod">
          <option value="UPI">UPI (Instant Verified)</option>
          <option value="CARD">Card (Hosted Checkout)</option>
          <option value="COD">Cash on Delivery</option>
        </select>
      </div>
      <button class="btn" id="placeOrderBtn" style="width:100%">Place Order · ${formatINR(quote.totalMinor)}</button>
    `);

    document.getElementById('closeM').onclick = closeModal;
    document.getElementById('placeOrderBtn').onclick = async () => {
      try {
        const paymentMethod = document.getElementById('payMethod').value;
        const order = await api('/orders', {
          method: 'POST',
          idempotencyKey: `web_${Date.now()}`,
          body: { quoteId: quote.quoteId, paymentMethod },
        });
        closeModal();
        showToast(`Order ${order.publicRef} placed! OTP: ${order.deliveryOtp}`);
        refreshHeaderState();
        switchView('orders');
      } catch (e) {
        showToast(e.message);
      }
    };
  } catch (e) {
    showToast(e.message);
  }
}

/* ==================== VIEWS ==================== */
async function renderDiscover(root) {
  const outlets = await api('/restaurants');
  state.outlets = outlets;
  const cuisines = ['All', 'North Indian', 'South Indian', 'Biryani', 'Thali', 'Snacks'];

  const shown = outlets.filter((o) => {
    if (state.vegOnly && !o.pureVeg) return false;
    if (state.cuisine !== 'All' && !o.cuisines.includes(state.cuisine)) return false;
    if (state.search) {
      const q = state.search.toLowerCase();
      if (!o.name.toLowerCase().includes(q) && !o.cuisines.some((c) => c.toLowerCase().includes(q))) return false;
    }
    return true;
  });

  root.innerHTML = `
    <section class="hero">
      <div>
        <span class="hero-eyebrow">India-First Connected Food Marketplace</span>
        <h1>Your local favourites, delivered &amp; bookable.</h1>
        <p>Order from verified Gwalior &amp; Datia kitchens with transparent server-verified pricing, or reserve a live table synced directly to restaurant POS portals.</p>
        <div class="search-bar">
          <input id="heroSearch" value="${state.search}" placeholder="Search restaurants, cuisines, biryani, thali..." />
          <button class="btn accent" id="heroSearchBtn">Search</button>
          <button class="btn secondary" id="openLocPickerBtn" type="button">📍 Set Delivery Pin</button>
        </div>
      </div>
      <div class="hero-stats">
        <div class="hero-stat"><strong>${outlets.length}</strong><span>Verified Kitchens</span></div>
        <div class="hero-stat"><strong>3 Classes</strong><span>POS, Web &amp; Partner Links</span></div>
        <div class="hero-stat"><strong>100%</strong><span>Transparent Bill Breakdown</span></div>
        <div class="hero-stat"><strong>Live</strong><span>Table Slot Capacity</span></div>
      </div>
    </section>

    <div class="toolbar">
      <div class="chips">
        ${cuisines
          .map((c) => `<button class="chip ${state.cuisine === c ? 'active' : ''}" data-cuisine="${c}">${c}</button>`)
          .join('')}
        <button class="chip ${state.vegOnly ? 'veg-active' : ''}" id="vegToggle">Pure Veg Only</button>
      </div>
      <span class="muted"><strong>${shown.length}</strong> restaurants available</span>
    </div>

    <div class="grid">
      ${shown
        .map(
          (o) => `
        <article class="card">
          <div class="card-img-wrap">
            <img src="${o.image}" alt="${o.name}" />
            <span class="img-badge">${o.sourceLabel}</span>
            <span class="img-rating">★ ${o.rating ?? 'New'} (${o.ratingCount})</span>
          </div>
          <div class="card-pad">
            <div class="row">
              <h3 class="card-title">${o.name}</h3>
              ${o.pureVeg ? '<span class="badge success">PURE VEG</span>' : ''}
            </div>
            <p class="muted">${o.cuisines.join(' · ')} · ${o.eta.minMinutes}–${o.eta.maxMinutes} min</p>
            <p class="muted">${o.deliveryFeeMinor === 0 ? 'Free delivery' : 'Delivery ' + formatINR(o.deliveryFeeMinor)} · FSSAI ${o.fssaiLicense}</p>
            ${o.offerBadge ? `<div style="margin-top:8px"><span class="badge warning">${o.offerBadge}</span></div>` : ''}
            <div class="row" style="margin-top:14px">
              <button class="btn open-menu-btn" data-id="${o.id}" style="flex:1">View Menu &amp; Order</button>
              ${o.dineInEnabled ? `<button class="btn secondary book-nav-btn" data-id="${o.id}">Book Table</button>` : ''}
            </div>
          </div>
        </article>`
        )
        .join('')}
    </div>
  `;

  document.getElementById('heroSearchBtn').onclick = () => {
    state.search = document.getElementById('heroSearch').value.trim();
    render();
  };
  const locBtn = document.getElementById('openLocPickerBtn');
  if (locBtn) {
    locBtn.onclick = () => {
      if (window.RasviyoLiveMaps) {
        window.RasviyoLiveMaps.openLocationPickerModal(api, showToast, openModal, closeModal, () => render());
      }
    };
  }
  document.getElementById('heroSearch').onkeydown = (e) => {
    if (e.key === 'Enter') {
      state.search = e.target.value.trim();
      render();
    }
  };
  document.querySelectorAll('[data-cuisine]').forEach((b) => {
    b.onclick = () => {
      state.cuisine = b.dataset.cuisine;
      render();
    };
  });
  document.getElementById('vegToggle').onclick = () => {
    state.vegOnly = !state.vegOnly;
    render();
  };
  document.querySelectorAll('.open-menu-btn').forEach((b) => {
    b.onclick = () => openMenuModal(b.dataset.id);
  });
  document.querySelectorAll('.book-nav-btn').forEach((b) => {
    b.onclick = () => switchView('dining');
  });
}

async function renderDining(root) {
  const venues = await api('/dining/restaurants');
  const today = new Date().toISOString().slice(0, 10);
  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>Dine-in &amp; Live Table Reservations</h2>
        <p class="muted">Concurrency-safe table holds synced with restaurant calendars.</p>
      </div>
    </div>
    <div class="grid">
      ${venues
        .map(
          (v) => `
        <div class="card">
          <div class="card-img-wrap">
            <img src="${v.image}" alt="${v.name}" />
            <span class="img-badge">${v.sourceClass === 'FIRST_PARTY_POS' ? 'Instant POS Confirm' : 'Merchant Confirm'}</span>
          </div>
          <div class="card-pad">
            <h3 class="card-title">${v.name}</h3>
            <p class="muted">${v.address} · ${v.totalTableSeats} total seats</p>
            <p class="muted">${v.cancellationPolicy}</p>
            <button class="btn book-slot-btn" data-id="${v.id}" data-name="${v.name}" style="width:100%;margin-top:12px">
              Check Live Slots (${today})
            </button>
          </div>
        </div>`
        )
        .join('')}
    </div>
  `;

  document.querySelectorAll('.book-slot-btn').forEach((btn) => {
    btn.onclick = async () => {
      const outletId = btn.dataset.id;
      const data = await api(`/dining/outlets/${outletId}/slots?date=${today}&partySize=2`);
      openModal(`
        <div class="row" style="margin-bottom:12px">
          <h2 style="margin:0">Book a Table · ${btn.dataset.name}</h2>
          <button class="btn secondary sm" id="closeM">Close</button>
        </div>
        <div class="field"><label>Date</label><input id="bkDate" value="${today}" /></div>
        <div class="field"><label>Party Size</label><input id="bkParty" type="number" min="1" max="12" value="2" /></div>
        <div class="field">
          <label>Available Slots</label>
          <div class="chips">
            ${data.slots
              .map(
                (s) =>
                  `<button class="chip slot-pick" data-slot="${s.label}" ${!s.bookable ? 'disabled' : ''}>${s.label} (${s.availableSeats} left)</button>`
              )
              .join('')}
          </div>
        </div>
        <button class="btn" id="confirmBkBtn" style="width:100%;margin-top:12px">Confirm Reservation</button>
      `);
      document.getElementById('closeM').onclick = closeModal;
      let pickedSlot = data.slots.find((s) => s.bookable)?.label || '08:00 PM';
      document.querySelectorAll('.slot-pick').forEach((sp) => {
        if (sp.dataset.slot === pickedSlot) sp.classList.add('active');
        sp.onclick = () => {
          document.querySelectorAll('.slot-pick').forEach((x) => x.classList.remove('active'));
          sp.classList.add('active');
          pickedSlot = sp.dataset.slot;
        };
      });
      document.getElementById('confirmBkBtn').onclick = async () => {
        try {
          const res = await api('/reservations', {
            method: 'POST',
            idempotencyKey: `web_res_${Date.now()}`,
            body: {
              outletId,
              date: document.getElementById('bkDate').value,
              slotLabel: pickedSlot,
              partySize: Number(document.getElementById('bkParty').value),
            },
          });
          closeModal();
          showToast(`Booking ${res.publicRef}: ${res.status}`);
          switchView('orders');
        } catch (e) {
          showToast(e.message);
        }
      };
    };
  });
}

async function renderOrders(root) {
  const [orders, bookings] = await Promise.all([api('/me/orders'), api('/me/reservations')]);
  root.innerHTML = `
    <div class="section-head"><h2>Your Food Orders (${orders.length})</h2></div>
    <div class="grid">
      ${
        orders.length === 0
          ? '<div class="card card-pad"><p class="muted">No orders placed yet. Open any restaurant to place your first order.</p></div>'
          : orders
              .map(
                (o) => `
        <div class="card card-pad">
          <div class="row"><strong>${o.outletName}</strong><span class="badge warning">${o.orderState}</span></div>
          <p class="muted">${o.publicRef} · ${formatINR(o.totalMinor)} · ${o.paymentMethod} (${o.paymentState})</p>
          <p class="muted">Delivery OTP: <strong>${o.deliveryOtp}</strong> · Pickup Code: ${o.pickupCode}</p>
          ${o.fulfillmentMode === 'DELIVERY' ? `<button class="btn secondary live-track-btn" data-order-id="${escapeHtml(o.id)}" style="margin-top:8px;padding:6px 12px;font-size:13px">🗺️ Live Map Track</button>` : ''}
        </div>`
              )
              .join('')
      }
    </div>
    <div class="section-head"><h2>Your Table Bookings (${bookings.length})</h2></div>
    <div class="grid">
      ${
        bookings.length === 0
          ? '<div class="card card-pad"><p class="muted">No table bookings yet.</p></div>'
          : bookings
              .map(
                (b) => `
        <div class="card card-pad">
          <div class="row"><strong>${b.outletName}</strong><span class="badge success">${b.status}</span></div>
          <p class="muted">${b.publicRef} · ${b.date} at ${b.slotLabel} · ${b.partySize} guests</p>
          ${b.confirmationCode ? `<p class="muted">Check-in code: <strong>${b.confirmationCode}</strong></p>` : ''}
        </div>`
              )
              .join('')
      }
    </div>
  `;

  root.querySelectorAll('.live-track-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (window.RasviyoLiveMaps) {
        window.RasviyoLiveMaps.openOrderTrackingModal(btn.dataset.orderId, api, showToast, openModal, closeModal);
      }
    });
  });
}

let posActiveSection = 'orders';
let posSelectedOutlet = 'ALL';
let posSelectedSource = 'ALL';
let posPollTimer = null;

function formatOrderSourceLabel(src) {
  switch (src) {
    case 'RASVIYO_MOBILE':
      return 'Rasviyo Mobile App';
    case 'RASVIYO_WEB':
      return 'Rasviyo Web Portal';
    case 'WEBSITE':
      return 'Website Orders';
    case 'POS':
      return 'POS Orders';
    case 'QR_MENU':
      return 'QR Menu Orders';
    default:
      return src || 'Rasviyo Web Portal';
  }
}

async function renderPartner(root) {
  if (posPollTimer) {
    clearInterval(posPollTimer);
    posPollTimer = null;
  }
  const [outlets, orders, connections] = await Promise.all([
    api('/partner/outlets', { user: 'u_partner_1' }),
    api(
      `/partner/orders?outletId=${encodeURIComponent(posSelectedOutlet)}&source=${encodeURIComponent(posSelectedSource)}`,
      { user: 'u_partner_1' },
    ),
    api('/partner/integrations/connections', { user: 'u_partner_1' }),
  ]);

  const selectedOutletObj = outlets.find((o) => o.id === posSelectedOutlet);
  const terminalLabel =
    posSelectedOutlet === 'ALL'
      ? `All Restaurants (${outlets.length}) · Live Terminal`
      : `${selectedOutletObj?.name || 'Restaurant'} · Live Terminal`;

  posPollTimer = setInterval(() => {
    if (state.view === 'partner' && posActiveSection === 'orders') {
      renderPartner(root);
    } else if (posPollTimer) {
      clearInterval(posPollTimer);
      posPollTimer = null;
    }
  }, 6000);

  const incomingCount = orders.filter((o) => o.orderState === 'SUBMITTED').length;
  const prepCount = orders.filter((o) => o.orderState === 'ACCEPTED' || o.orderState === 'PREPARING').length;
  const readyCount = orders.filter((o) => o.orderState === 'READY_FOR_PICKUP').length;

  root.innerHTML = `
    <div class="pos-shell">
      <aside class="pos-sidebar card">
        <div class="pos-sidebar-head">
          <div class="pi-kicker">RASVIYO POS &amp; KDS</div>
          <h3 style="margin:2px 0 0">Restaurant POS</h3>
          <p class="muted" style="font-size:12px;margin:2px 0 0">${terminalLabel}</p>
        </div>

        <nav class="pos-nav" aria-label="POS Side Menu">
          <div class="pos-nav-group">OPERATIONS</div>
          <button type="button" class="pos-nav-btn ${posActiveSection === 'orders' ? 'active' : ''}" data-possec="orders">
            <span>Live Orders &amp; KDS</span>
            <span class="pos-pill ${incomingCount ? 'alert' : ''}">${orders.length}</span>
          </button>
          <button type="button" class="pos-nav-btn ${posActiveSection === 'outlets' ? 'active' : ''}" data-possec="outlets">
            <span>Outlets &amp; Kitchen Status</span>
            <span class="pos-pill">${outlets.length}</span>
          </button>

          <div class="pos-nav-group">CHANNELS &amp; MCP</div>
          <button type="button" class="pos-nav-btn ${posActiveSection === 'rasviyo-marketplace' ? 'active' : ''}" data-possec="rasviyo-marketplace">
            <span>Rasviyo Marketplace</span>
            <span class="pos-pill">Native</span>
          </button>
          <button type="button" class="pos-nav-btn swiggy-accent ${posActiveSection === 'swiggy-mcp' ? 'active' : ''}" data-possec="swiggy-mcp">
            <span>Swiggy MCP Builders</span>
            <span class="pos-pill swiggy">62 Tools</span>
          </button>
          <button type="button" class="pos-nav-btn ${posActiveSection === 'channels' ? 'active' : ''}" data-possec="channels">
            <span>Connected Channels</span>
            <span class="pos-pill">${connections.length}</span>
          </button>
        </nav>

        <div class="pos-sidebar-foot">
          <button class="btn" style="width:100%" id="partnerAddPlatform">+ Add Platform / POS</button>
        </div>
      </aside>

      <section class="pos-main" id="posMainPane"></section>
    </div>
  `;

  document.getElementById('partnerAddPlatform').onclick = () => openAddPlatformModal(outlets);
  root.querySelectorAll('[data-possec]').forEach((btn) => {
    btn.onclick = () => {
      posActiveSection = btn.dataset.possec;
      renderPartner(root);
    };
  });

  const main = root.querySelector('#posMainPane');

  if (posActiveSection === 'rasviyo-marketplace') {
    const branches = await api('/partner/marketplace/settings', { user: 'u_partner_1' });
    const b = branches[0];
    if (!b) {
      main.innerHTML = '<div class="card card-pad"><p class="muted">No Khana Khajana outlets assigned to this account.</p></div>';
      return;
    }
    const s = b.settings;
    const toggleFields = [
      ['marketplaceEnabled', 'Enable Rasviyo Marketplace'],
      ['publishRestaurantProfile', 'Publish restaurant profile'],
      ['publishFoodCategories', 'Publish food categories'],
      ['syncFoodImages', 'Synchronize food images'],
      ['syncMenuPrices', 'Synchronize menu prices'],
      ['syncStockAvailability', 'Synchronize stock availability'],
      ['syncVariantsAddons', 'Synchronize variations and add-ons'],
      ['acceptRasviyoOrders', 'Accept Rasviyo orders'],
      ['forwardToPos', 'Forward orders to POS'],
      ['forwardToKitchenTv', 'Forward orders to Kitchen TV'],
      ['enableOrderStatusSync', 'Enable order status synchronization'],
      ['deliveryAvailable', 'Delivery availability enabled'],
    ];
    main.innerHTML = `
      <div class="pi-head">
        <div>
          <div class="pi-kicker">KHANA KHAJANA NATIVE MODULE</div>
          <h2>Rasviyo Marketplace Settings — ${b.outletName}</h2>
          <p class="muted">Publish your existing Khana Khajana menu to Rasviyo without recreating any dish. Set optional marketplace-specific prices without overwriting POS prices.</p>
        </div>
      </div>
      <div class="card card-pad" style="margin-bottom:14px">
        <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px">
          ${toggleFields
            .map(
              ([key, label]) => `
            <label style="display:flex;align-items:center;gap:8px;padding:8px;border:1px solid #e2e8f0;border-radius:10px;cursor:pointer">
              <input type="checkbox" class="kk-mkt-chk" data-key="${key}" ${s[key] ? 'checked' : ''} />
              <span>${label}</span>
            </label>`
            )
            .join('')}
        </div>
        <div class="row" style="margin-top:14px">
          <button type="button" class="btn" id="saveKkMktBtn">Save Rasviyo Marketplace Settings</button>
        </div>
      </div>
      <div class="card card-pad">
        <h3>Marketplace-Specific Price Overrides (Optional)</h3>
        <p class="muted" style="margin-bottom:10px">Source POS prices remain unchanged. Leave blank to sync exact POS price.</p>
        <table class="table">
          <thead><tr><th>Item</th><th>Category</th><th>POS Price</th><th>Rasviyo Override (₹)</th></tr></thead>
          <tbody>
            ${b.items
              .map((it) => {
                const ov = s.priceOverridesMinor && s.priceOverridesMinor[it.id];
                return `<tr>
                  <td>${it.name}</td>
                  <td>${it.categoryName}</td>
                  <td>${formatINR(it.posPriceMinor)}</td>
                  <td><input type="number" step="1" min="1" class="kk-ov-inp" data-item="${it.id}" value="${ov ? Math.round(ov / 100) : ''}" placeholder="${Math.round(it.posPriceMinor / 100)}" style="max-width:110px" /></td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
        <div class="row" style="margin-top:12px">
          <button type="button" class="btn secondary" id="saveKkOvBtn">Save Marketplace Price Overrides</button>
        </div>
      </div>
    `;
    main.querySelector('#saveKkMktBtn').onclick = async () => {
      const patch = {};
      main.querySelectorAll('.kk-mkt-chk').forEach((el) => { patch[el.dataset.key] = el.checked; });
      await api(`/partner/marketplace/settings/${b.outletId}`, { method: 'PUT', user: 'u_partner_1', body: patch });
      showToast('Rasviyo Marketplace settings saved');
      renderPartner(root);
    };
    main.querySelector('#saveKkOvBtn').onclick = async () => {
      const priceOverridesMinor = {};
      main.querySelectorAll('.kk-ov-inp').forEach((el) => {
        const val = Number(el.value);
        if (val > 0) priceOverridesMinor[el.dataset.item] = Math.round(val * 100);
      });
      await api(`/partner/marketplace/price-overrides/${b.outletId}`, {
        method: 'PUT',
        user: 'u_partner_1',
        body: { priceOverridesMinor },
      });
      showToast('Marketplace price overrides updated');
      renderPartner(root);
    };
    return;
  }

  if (posActiveSection === 'swiggy-mcp') {
    if (window.RasviyoSwiggyMcp) {
      await window.RasviyoSwiggyMcp.render(main);
    } else {
      main.innerHTML = '<div class="card card-pad"><h3>Swiggy MCP module loading...</h3></div>';
    }
    return;
  }

  if (posActiveSection === 'outlets') {
    main.innerHTML = `
      <div class="pi-head">
        <div>
          <h2>POS Outlets &amp; Kitchen Status</h2>
          <p class="muted">Active restaurant branches synced with Rasviyo Marketplace &amp; POS.</p>
        </div>
      </div>
      <div class="grid">
        ${outlets
          .map(
            (o) => `
          <div class="card card-pad">
            <div class="row"><strong>${o.name}</strong><span class="badge success">${o.isOpen ? 'OPEN' : 'CLOSED'}</span></div>
            <p class="muted" style="margin:6px 0">${o.address || o.cityName || 'Gwalior'} · PIN ${o.pinCode || '474002'}</p>
            <div class="chips">
              <span class="badge info">Avg Prep: ${o.avgPrepMinutes || 20} min</span>
              ${o.dineInEnabled ? '<span class="badge success">Dine-In Enabled</span>' : ''}
            </div>
          </div>`
          )
          .join('')}
      </div>
    `;
    return;
  }

  if (posActiveSection === 'channels') {
    main.innerHTML = `
      <div class="pi-head">
        <div>
          <h2>Connected POS, Website &amp; Partner Channels (${connections.length})</h2>
          <p class="muted">Sync menus, prices, and inventory across authorized channels or revoke connectors cleanly.</p>
        </div>
        <button class="btn sm" id="posAddChanBtn">+ Add Platform / Portal</button>
      </div>
      <div class="grid">
        ${connections
          .map(
            (c) => `
          <div class="card card-pad">
            <div class="row"><strong>${c.providerName}</strong><span class="badge ${c.status === 'ACTIVE' ? 'success' : 'warning'}">${c.status}</span></div>
            <p class="muted">${c.outletName} · ${c.connectorClass}</p>
            <p class="muted">Endpoint: ${c.endpointHost}</p>
            <p class="muted">Capabilities: ${c.capabilities.join(', ')}</p>
            <div class="row" style="margin-top:12px;gap:8px">
              <button class="btn secondary sm sync-conn" data-id="${c.id}">Sync Catalog</button>
              ${c.status !== 'REVOKED' ? `<button class="btn danger sm revoke-conn" data-id="${c.id}">Revoke</button>` : ''}
            </div>
          </div>`
          )
          .join('')}
      </div>
    `;
    main.querySelector('#posAddChanBtn').onclick = () => openAddPlatformModal(outlets);
    main.querySelectorAll('.sync-conn').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await api(`/partner/integrations/connections/${b.dataset.id}/sync`, { method: 'POST', user: 'u_partner_1' });
          showToast(`Synced ${res.syncedItems} items`);
          renderPartner(root);
        } catch (e) {
          showToast(e.message);
        }
      };
    });
    main.querySelectorAll('.revoke-conn').forEach((b) => {
      b.onclick = async () => {
        await api(`/partner/integrations/connections/${b.dataset.id}/revoke`, { method: 'POST', user: 'u_partner_1' });
        showToast('Connector revoked safely');
        renderPartner(root);
      };
    });
    return;
  }

  // Default: Live POS Orders & Kitchen Display System (KDS)
  main.innerHTML = `
    <div class="pi-head">
      <div>
        <h2>Live POS Orders &amp; Kitchen Display (KDS)</h2>
        <p class="muted">Manage incoming orders across all local &amp; connected restaurants in real time.</p>
      </div>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <select id="posOutletFilter" class="input" style="width:auto;min-width:170px">
          <option value="ALL" ${posSelectedOutlet === 'ALL' ? 'selected' : ''}>All Restaurants (${outlets.length})</option>
          ${outlets.map((o) => `<option value="${o.id}" ${posSelectedOutlet === o.id ? 'selected' : ''}>${o.name}</option>`).join('')}
        </select>
        <select id="posSourceFilter" class="input" style="width:auto;min-width:170px" aria-label="Filter by Order Source">
          <option value="ALL" ${posSelectedSource === 'ALL' ? 'selected' : ''}>All Orders</option>
          <option value="WEBSITE" ${posSelectedSource === 'WEBSITE' ? 'selected' : ''}>Website Orders</option>
          <option value="RASVIYO_MOBILE" ${posSelectedSource === 'RASVIYO_MOBILE' ? 'selected' : ''}>Rasviyo Mobile App</option>
          <option value="RASVIYO_WEB" ${posSelectedSource === 'RASVIYO_WEB' ? 'selected' : ''}>Rasviyo Web Portal</option>
          <option value="POS" ${posSelectedSource === 'POS' ? 'selected' : ''}>POS Orders</option>
          <option value="QR_MENU" ${posSelectedSource === 'QR_MENU' ? 'selected' : ''}>QR Menu Orders</option>
        </select>
        <button class="btn secondary sm" id="posRefreshOrdersBtn">↻ Refresh</button>
        <button class="btn secondary sm" id="posOpenSwiggyBtn">Open Swiggy MCP (62 Tools) →</button>
      </div>
    </div>

    <div class="kpi-grid" style="margin-bottom:14px">
      <div class="kpi"><div class="kpi-label">Incoming Orders</div><div class="kpi-val">${incomingCount}</div><div class="kpi-sub">Awaiting POS acceptance</div></div>
      <div class="kpi"><div class="kpi-label">In Kitchen (KDS)</div><div class="kpi-val">${prepCount}</div><div class="kpi-sub">Accepted &amp; preparing</div></div>
      <div class="kpi"><div class="kpi-label">Ready for Pickup</div><div class="kpi-val">${readyCount}</div><div class="kpi-sub">Waiting for rider handoff</div></div>
      <div class="kpi"><div class="kpi-label">Connected Channels</div><div class="kpi-val">${connections.length}</div><div class="kpi-sub">POS · Web · Swiggy MCP</div></div>
    </div>

    <div class="grid">
      ${
        orders.length === 0
          ? '<div class="card card-pad"><p class="muted">No active kitchen orders right now for this filter. Place an order from Discover or the Mobile App to see it appear live here.</p></div>'
          : orders
              .map(
                (o) => `
        <div class="card card-pad">
          <div class="row" style="justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
            <strong>${o.publicRef} · ${formatINR(o.totalMinor)}</strong>
            <div class="row" style="gap:6px">
              <span class="badge info">${formatOrderSourceLabel(o.orderSource)}</span>
              <span class="badge ${o.orderState === 'DELIVERED' ? 'success' : o.orderState === 'REJECTED' || o.orderState === 'CANCELLED_BY_CUSTOMER' || o.orderState === 'CANCELLED_BY_OPS' ? 'danger' : 'warning'}">${o.orderState}</span>
            </div>
          </div>
          <p class="muted" style="margin:4px 0 0;font-size:12px">
            <strong>${o.outletName || o.outletId}</strong> · ${o.fulfillmentMode || 'DELIVERY'} · Prep: ${o.prepTimeMinutes || 20} min · ${new Date(o.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
          <p class="muted" style="margin:3px 0 0;font-size:12px">
            Customer: <strong>${o.customerName || 'Rasviyo Customer'}</strong>${o.customerPhone ? ` (${o.customerPhone})` : ''} · Payment: <strong>${o.paymentMethod}</strong> (${o.paymentState})
          </p>
          ${
            o.externalOrderId
              ? `<p class="muted" style="margin:3px 0 0;font-size:11.5px">Restaurant Order ID: <code>${o.externalOrderId}</code> · Sync: <strong>${o.syncStatus || o.connectorSyncState}</strong></p>`
              : `<p class="muted" style="margin:3px 0 0;font-size:11.5px">Sync Status: <strong>${o.syncStatus || o.connectorSyncState}</strong></p>`
          }
          ${
            o.fulfillmentMode !== 'PICKUP' && ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP'].includes(o.orderState)
              ? o.assignedRiderName
                ? `<div style="margin-top:6px"><span class="badge success">🛵 Rider: ${o.assignedRiderName}${o.pickupCode ? ` · Pickup Code: ${o.pickupCode}` : ''}</span></div>`
                : `<div style="margin-top:6px"><span class="badge warning">⏳ Waiting for Rider to accept...</span></div>`
              : ''
          }
          <p class="muted" style="margin:6px 0">${o.lines
            .map(
              (l) =>
                `${l.quantity}× ${l.name}${l.variantLabel ? ` (${l.variantLabel})` : ''}${
                  l.modifierLabels && l.modifierLabels.length ? ` [+ ${l.modifierLabels.join(', ')}]` : ''
                }`,
            )
            .join(', ')}</p>
          ${o.specialInstructions ? `<p style="margin:4px 0;font-size:12px;color:#b45309"><strong>Note:</strong> ${o.specialInstructions}</p>` : ''}
          ${o.cancellationReason ? `<p style="margin:4px 0;font-size:12px;color:#b91c1c"><strong>Cancellation / Rejection:</strong> ${o.cancellationReason}</p>` : ''}
          <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap">
            ${o.orderState === 'SUBMITTED' ? `<button class="btn sm act-ord" data-id="${o.id}" data-act="accept">Accept</button><button class="btn danger sm act-ord" data-id="${o.id}" data-act="reject">Reject</button>` : ''}
            ${o.orderState === 'ACCEPTED' ? `<button class="btn sm act-ord" data-id="${o.id}" data-act="start-preparation">Start Preparing</button>` : ''}
            ${o.orderState === 'PREPARING' ? `<button class="btn sm act-ord" data-id="${o.id}" data-act="ready">Mark Ready</button>` : ''}
            ${o.orderState === 'READY_FOR_PICKUP' ? `<button class="btn sm act-ord" data-id="${o.id}" data-act="dispatch">Out for Delivery</button><button class="btn secondary sm act-ord" data-id="${o.id}" data-act="deliver">Mark Delivered</button>` : ''}
            ${o.orderState === 'PICKED_UP' ? `<button class="btn sm act-ord" data-id="${o.id}" data-act="deliver">Mark Delivered</button>` : ''}
          </div>
        </div>`
              )
              .join('')
      }
    </div>
  `;
  const outletFilter = main.querySelector('#posOutletFilter');
  if (outletFilter) {
    outletFilter.onchange = () => {
      posSelectedOutlet = outletFilter.value;
      renderPartner(root);
    };
  }
  const sourceFilter = main.querySelector('#posSourceFilter');
  if (sourceFilter) {
    sourceFilter.onchange = () => {
      posSelectedSource = sourceFilter.value;
      renderPartner(root);
    };
  }
  const refreshBtn = main.querySelector('#posRefreshOrdersBtn');
  if (refreshBtn) refreshBtn.onclick = () => renderPartner(root);

  main.querySelector('#posOpenSwiggyBtn').onclick = () => {
    posActiveSection = 'swiggy-mcp';
    renderPartner(root);
  };

  main.querySelectorAll('.act-ord').forEach((b) => {
    b.onclick = async () => {
      try {
        await api(`/partner/orders/${b.dataset.id}/${b.dataset.act}`, { method: 'POST', user: 'u_partner_1', body: {} });
        showToast(`Order updated (${b.dataset.act})`);
        renderPartner(root);
      } catch (e) {
        showToast(e.message);
      }
    };
  });
}

async function renderOps(root) {
  const [dash, outlets, connections, conflicts, journals] = await Promise.all([
    api('/ops/dashboard', { user: 'u_ops_1' }),
    api('/restaurants'),
    api('/ops/integrations/connections', { user: 'u_ops_1' }),
    api('/ops/integrations/conflicts', { user: 'u_ops_1' }),
    api('/ops/ledger/journals', { user: 'u_ops_1' }),
  ]);

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>Operations &amp; Integration Hub</h2>
        <p class="muted">Connect multiple restaurant platforms, activate connectors, resolve conflicts, and audit the double-entry ledger.</p>
      </div>
      <button class="btn" id="opsAddPlatform">+ Add New Platform</button>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><span>Active Orders</span><strong>${dash.activeOrders}</strong></div>
      <div class="kpi"><span>Unassigned</span><strong>${dash.unassignedDeliveries}</strong></div>
      <div class="kpi"><span>Table Bookings</span><strong>${dash.totalReservations}</strong></div>
      <div class="kpi"><span>Active Platforms</span><strong>${dash.activeConnections}</strong></div>
      <div class="kpi"><span>Open Conflicts</span><strong>${dash.openIntegrationConflicts}</strong></div>
      <div class="kpi"><span>Ledger Journals</span><strong>${dash.ledgerJournalCount}</strong></div>
    </div>

    <div class="section-head"><h2>Platform Connections (${connections.length})</h2></div>
    <div class="grid">
      ${connections
        .map(
          (c) => `
        <div class="card card-pad">
          <div class="row"><strong>${c.providerName}</strong><span class="badge ${c.status === 'ACTIVE' ? 'success' : 'warning'}">${c.status}</span></div>
          <p class="muted">${c.outletName} · ${c.connectorClass} · ${c.endpointHost}</p>
          ${c.status !== 'ACTIVE' ? `<button class="btn secondary sm activate-conn" data-id="${c.id}" style="margin-top:10px">Activate Platform</button>` : ''}
        </div>`
        )
        .join('')}
    </div>

    <div class="section-head"><h2>Integration Conflicts (${conflicts.length})</h2></div>
    <div class="grid">
      ${conflicts
        .map(
          (cf) => `
        <div class="card card-pad">
          <div class="row"><strong>${cf.type}</strong><span class="badge ${cf.status === 'RESOLVED' ? 'success' : 'error'}">${cf.status}</span></div>
          <p class="muted">${cf.summary}</p>
          ${cf.status === 'OPEN' ? `<button class="btn sm resolve-cf" data-id="${cf.id}" style="margin-top:10px">Resolve with Audit</button>` : ''}
        </div>`
        )
        .join('')}
    </div>

    <div class="section-head"><h2>Double-Entry Ledger Journals (${journals.length})</h2></div>
    <div class="grid">
      ${
        journals.length === 0
          ? '<div class="card card-pad"><p class="muted">No journals posted yet.</p></div>'
          : journals
              .slice(0, 6)
              .map(
                (j) => `
        <div class="card card-pad">
          <strong>${j.sourceType} · ${j.id}</strong>
          ${j.entries.map((e) => `<p class="muted">${e.account}: ${e.debitMinor > 0 ? 'DR ' + formatINR(e.debitMinor) : 'CR ' + formatINR(e.creditMinor)}</p>`).join('')}
        </div>`
              )
              .join('')
      }
    </div>
  `;

  document.getElementById('opsAddPlatform').onclick = () => openAddPlatformModal(outlets);
  document.querySelectorAll('.activate-conn').forEach((b) => {
    b.onclick = async () => {
      await api(`/ops/integrations/connections/${b.dataset.id}/activate`, { method: 'POST', user: 'u_ops_1' });
      showToast('Platform connection activated');
      render();
    };
  });
  document.querySelectorAll('.resolve-cf').forEach((b) => {
    b.onclick = async () => {
      await api(`/ops/integrations/conflicts/${b.dataset.id}/resolve`, {
        method: 'POST',
        user: 'u_ops_1',
        body: { resolutionNote: 'Verified canonical menu price with restaurant' },
      });
      showToast('Conflict resolved & logged to audit trail');
      render();
    };
  });
}

function renderPrivacy(root) {
  root.innerHTML = `
    <div class="card card-pad" style="max-width:680px">
      <h2 style="margin-top:0">Privacy, Data Export &amp; Account Deletion</h2>
      <p class="muted">Aligned with India DPDP guidelines and Apple/Google Play account deletion requirements. Customers can initiate verified export or deletion requests here or in the mobile app.</p>
      <div style="display:flex;gap:10px;margin-top:16px">
        <button id="exportBtn" class="btn secondary">Request Data Export</button>
        <button id="deleteBtn" class="btn danger">Request Account Deletion</button>
      </div>
      <p id="privStatus" class="muted" style="margin-top:14px"></p>
    </div>
  `;
  document.getElementById('exportBtn').onclick = async () => {
    const res = await api('/me/privacy-requests', { method: 'POST', body: { type: 'EXPORT' } });
    document.getElementById('privStatus').textContent = `Export request logged: ${res.id} (${res.status})`;
  };
  document.getElementById('deleteBtn').onclick = async () => {
    const res = await api('/me/privacy-requests', { method: 'POST', body: { type: 'DELETE' } });
    document.getElementById('privStatus').textContent = `Deletion request logged: ${res.id} (${res.status})`;
  };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function renderConnectedRestaurants(root) {
  let websites = [];
  try {
    const res = await api('/ops/restaurants');
    websites = Array.isArray(res) ? res : res?.restaurants || [];
  } catch (err) {
    root.innerHTML = `<div class="empty">Unable to load connected restaurants: ${escapeHtml(err.message)}</div>`;
    return;
  }

  const liveCount = websites.filter((w) => w.published).length;
  const disconnectedCount = websites.length - liveCount;
  const totalItems = websites.reduce((sum, w) => sum + (Number(w.syncedItemsCount) || 0), 0);

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>Connected Restaurants</h2>
        <p class="muted" style="margin:4px 0 0">Manage connected external restaurants. Disconnecting a restaurant immediately hides it from Discover.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn secondary" id="refreshConnectedBtn">Refresh</button>
        <button class="btn" id="gotoConnectNewBtn">+ Connect New Website</button>
      </div>
    </div>

    <div class="grid-3" style="margin-bottom:20px">
      <div class="card" style="padding:16px">
        <div class="muted" style="font-size:12px">LIVE ON DISCOVER</div>
        <div style="font-size:28px;font-weight:800;color:#15803d;margin-top:4px">${liveCount}</div>
      </div>
      <div class="card" style="padding:16px">
        <div class="muted" style="font-size:12px">DISCONNECTED (HIDDEN)</div>
        <div style="font-size:28px;font-weight:800;color:#b91c1c;margin-top:4px">${disconnectedCount}</div>
      </div>
      <div class="card" style="padding:16px">
        <div class="muted" style="font-size:12px">TOTAL SYNCED DISHES</div>
        <div style="font-size:28px;font-weight:800;margin-top:4px">${totalItems}</div>
      </div>
    </div>

    ${
      websites.length === 0
        ? `<div class="empty">No connected restaurants yet. Click <strong>+ Connect New Website</strong> to onboard a restaurant.</div>`
        : `<div style="display:grid;gap:14px">
            ${websites
              .map((w) => {
                const isLive = Boolean(w.published);
                const statusBadge = isLive
                  ? `<span class="badge" style="background:#dcfce7;color:#166534;border:1px solid #86efac">CONNECTED · LIVE ON DISCOVER</span>`
                  : `<span class="badge" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5">DISCONNECTED · HIDDEN</span>`;
                return `
                  <div class="card" style="padding:16px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap">
                    <div style="min-width:240px;flex:1">
                      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                        <strong style="font-size:16px">${escapeHtml(w.merchantName || w.id)}</strong>
                        ${statusBadge}
                      </div>
                      <div class="muted" style="font-size:13px;margin-top:4px">${escapeHtml(w.websiteUrl || '—')}</div>
                      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:8px;font-size:12px" class="muted">
                        <span>Mode: <strong>${escapeHtml(w.activationMode || 'NATIVE_CONNECT')}</strong></span>
                        <span>Synced Items: <strong>${Number(w.syncedItemsCount) || 0}</strong></span>
                        <span>Ordering: <strong>${w.orderingSupported ? 'Enabled' : 'Catalog Only'}</strong></span>
                        <span>ID: <code>${escapeHtml(w.id)}</code></span>
                      </div>
                    </div>
                    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                      ${
                        isLive
                          ? `<button class="btn secondary toggle-publish-btn" data-id="${escapeHtml(w.id)}" data-publish="false" style="border-color:#fca5a5;color:#b91c1c">Disconnect (Hide from Discover)</button>`
                          : `<button class="btn toggle-publish-btn" data-id="${escapeHtml(w.id)}" data-publish="true">Reconnect (Show on Discover)</button>`
                      }
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>`
    }
  `;

  document.getElementById('refreshConnectedBtn')?.addEventListener('click', () => renderConnectedRestaurants(root));
  document.getElementById('gotoConnectNewBtn')?.addEventListener('click', () => switchView('integrations'));
  root.querySelectorAll('.toggle-publish-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const publish = btn.dataset.publish === 'true';
      btn.disabled = true;
      try {
        await api(`/ops/restaurants/${encodeURIComponent(id)}/visibility`, {
          method: 'POST',
          body: { visible: publish },
        });
        showToast(publish ? 'Restaurant reconnected and live on Discover' : 'Restaurant disconnected and hidden from Discover');
        await renderConnectedRestaurants(root);
      } catch (err) {
        showToast(err.message || 'Failed to update connection status');
        btn.disabled = false;
      }
    });
  });
}

async function renderAllUsers(root) {
  let payload;
  try {
    payload = await api('/ops/users');
  } catch (err) {
    root.innerHTML = `<div class="empty">Unable to load users: ${escapeHtml(err.message)}</div>`;
    return;
  }

  const allUsers = payload?.users || [];
  const restaurants = payload?.restaurants || [];
  const searchQuery = (state.userSearch || '').toLowerCase();
  const roleFilter = state.userRoleFilter || 'ALL';

  const filteredUsers = allUsers.filter((u) => {
    const matchesRole = roleFilter === 'ALL' || (u.roles || []).includes(roleFilter);
    const hay = `${u.name || ''} ${u.email || ''} ${u.phone || ''}`.toLowerCase();
    const matchesSearch = !searchQuery || hay.includes(searchQuery);
    return matchesRole && matchesSearch;
  });

  const restNameById = new Map(restaurants.map((r) => [r.id, r.name]));

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>All Users &amp; Restaurant Assignments</h2>
        <p class="muted" style="margin:4px 0 0">View every registered user and assign or unassign restaurants for partner management.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input id="userSearchInput" type="search" placeholder="Search name, email, phone..." value="${escapeHtml(state.userSearch || '')}" style="padding:8px 12px;border:1px solid #d1d5db;border-radius:8px;min-width:220px" />
        <select id="userRoleFilter" style="padding:8px 12px;border:1px solid #d1d5db;border-radius:8px">
          <option value="ALL" ${roleFilter === 'ALL' ? 'selected' : ''}>All Roles (${allUsers.length})</option>
          <option value="CUSTOMER" ${roleFilter === 'CUSTOMER' ? 'selected' : ''}>Customer</option>
          <option value="PARTNER_OWNER" ${roleFilter === 'PARTNER_OWNER' ? 'selected' : ''}>Restaurant Partner</option>
          <option value="RIDER" ${roleFilter === 'RIDER' ? 'selected' : ''}>Rider</option>
          <option value="OPS_ADMIN" ${roleFilter === 'OPS_ADMIN' ? 'selected' : ''}>Ops Admin</option>
          <option value="SUPER_ADMIN" ${roleFilter === 'SUPER_ADMIN' ? 'selected' : ''}>Super Admin</option>
        </select>
        <button class="btn secondary" id="refreshUsersBtn">Refresh</button>
      </div>
    </div>

    ${
      filteredUsers.length === 0
        ? `<div class="empty">No users match the current filter.</div>`
        : `<div style="display:grid;gap:14px">
            ${filteredUsers
              .map((u) => {
                const assignedIds = new Set(u.outletIds || []);
                const assignedLabels = (u.outletIds || []).map((id) => restNameById.get(id) || id);
                return `
                  <div class="card" style="padding:16px">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
                      <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                          <strong style="font-size:15px">${escapeHtml(u.name || u.id)}</strong>
                          ${(u.roles || []).map((r) => `<span class="badge">${escapeHtml(r)}</span>`).join('')}
                        </div>
                        <div class="muted" style="font-size:13px;margin-top:4px">${escapeHtml(u.email || '—')} · ${escapeHtml(u.phone || '—')}</div>
                        <div style="font-size:12px;margin-top:6px">
                          Assigned Restaurants:
                          ${
                            assignedLabels.length > 0
                              ? assignedLabels.map((n) => `<span class="badge" style="background:#eef2ff;color:#3730a3;margin-right:4px">${escapeHtml(n)}</span>`).join('')
                              : '<span class="muted">None</span>'
                          }
                        </div>
                      </div>
                    </div>

                    <div style="margin-top:12px;padding-top:12px;border-top:1px solid #f1f5f9">
                      <div style="font-size:12px;font-weight:600;margin-bottom:8px">Assign Restaurants to ${escapeHtml(u.name || u.email)}:</div>
                      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:10px">
                        ${
                          restaurants.length === 0
                            ? '<span class="muted" style="font-size:12px">No restaurants available to assign.</span>'
                            : restaurants
                                .map(
                                  (r) => `
                                  <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;padding:4px 10px;border:1px solid #e2e8f0;border-radius:8px;cursor:pointer;background:${assignedIds.has(r.id) ? '#f0fdf4' : '#fff'}">
                                    <input type="checkbox" class="assign-rest-cb" data-user="${escapeHtml(u.id)}" value="${escapeHtml(r.id)}" ${assignedIds.has(r.id) ? 'checked' : ''} />
                                    <span>${escapeHtml(r.name)}</span>
                                    ${r.published ? '' : '<span class="muted" style="font-size:11px">(Hidden)</span>'}
                                  </label>
                                `
                                )
                                .join('')
                        }
                      </div>
                      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
                        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer">
                          <input type="checkbox" class="grant-partner-cb" data-user="${escapeHtml(u.id)}" ${(u.roles || []).includes('PARTNER_OWNER') ? 'checked' : ''} />
                          <span>Grant Restaurant Partner role (PARTNER_OWNER)</span>
                        </label>
                        <button class="btn save-user-rest-btn" data-user="${escapeHtml(u.id)}" style="padding:6px 14px;font-size:13px">Save Assignment</button>
                      </div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>`
    }
  `;

  document.getElementById('userSearchInput')?.addEventListener('input', (e) => {
    state.userSearch = e.target.value;
    renderAllUsers(root);
  });
  document.getElementById('userRoleFilter')?.addEventListener('change', (e) => {
    state.userRoleFilter = e.target.value;
    renderAllUsers(root);
  });
  document.getElementById('refreshUsersBtn')?.addEventListener('click', () => renderAllUsers(root));

  root.querySelectorAll('.save-user-rest-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const userId = btn.dataset.user;
      const checked = Array.from(root.querySelectorAll(`.assign-rest-cb[data-user="${CSS.escape(userId)}"]:checked`)).map((el) => el.value);
      const grantPartner = Boolean(root.querySelector(`.grant-partner-cb[data-user="${CSS.escape(userId)}"]`)?.checked);
      btn.disabled = true;
      try {
        await api(`/ops/users/${encodeURIComponent(userId)}/restaurants`, {
          method: 'PUT',
          body: { outletIds: checked, grantPartnerRole: grantPartner },
        });
        showToast('User restaurant assignment saved');
        await renderAllUsers(root);
      } catch (err) {
        showToast(err.message || 'Failed to save assignment');
        btn.disabled = false;
      }
    });
  });
}

function switchView(view) {
  if (
    (view === 'ops' || view === 'integrations' || view === 'connected-restaurants' || view === 'users' || view === 'live-ops-map') &&
    !state.user?.roles?.includes('OPS_ADMIN') &&
    !state.user?.roles?.includes('SUPER_ADMIN')
  ) {
    showToast('Ops or Super Admin sign-in is required');
    openLoginModal();
    return;
  }
  if (view === 'partner' && !state.user?.roles?.some((r) => ['PARTNER_OWNER', 'PARTNER_MANAGER', 'PARTNER_KITCHEN', 'OPS_ADMIN'].includes(r))) {
    showToast('Partner access is required');
    openLoginModal();
    return;
  }
  state.view = view;
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === view);
  });
  render();
}

window.kkApi = api;
window.kkToast = showToast;
window.kkDownloadCsv = async (path, filename) => {
  try {
    const headers = {};
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    else headers['x-demo-user-id'] = 'u_ops_1';
    const res = await fetch(`${API_BASE}${path}`, { headers });
    if (!res.ok) throw new Error(`Export failed (HTTP ${res.status})`);
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    showToast(`Downloaded ${filename}`);
  } catch (e) {
    showToast(e.message);
  }
};

async function render() {
  const root = document.getElementById('app');
  root.innerHTML = '<div class="loading">Loading...</div>';
  document.body.classList.toggle('super-admin-full', state.view === 'integrations' || state.view === 'partner');
  try {
    if (state.view === 'discover') await renderDiscover(root);
    else if (state.view === 'dining') await renderDining(root);
    else if (state.view === 'orders') await renderOrders(root);
    else if (state.view === 'partner') await renderPartner(root);
    else if (state.view === 'live-ops-map' && window.RasviyoLiveMaps) await window.RasviyoLiveMaps.renderLiveOpsMap(root, api, showToast);
    else if (state.view === 'connected-restaurants') await renderConnectedRestaurants(root);
    else if (state.view === 'users') await renderAllUsers(root);
    else if (state.view === 'integrations' && window.KKIntegrations) await window.KKIntegrations.render(root);
    else if (state.view === 'ops') await renderOps(root);
    else renderPrivacy(root);
  } catch (err) {
    root.innerHTML = `
      <div class="card card-pad" style="max-width:560px;margin:40px auto">
        <h3 style="margin-top:0">Backend API not reachable</h3>
        <p class="muted">Start the backend server in a terminal with <code>npm run dev:backend</code>, then refresh this page. (${err.message})</p>
      </div>
    `;
  }
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});
document.getElementById('brandHome').addEventListener('click', () => switchView('discover'));
document.getElementById('loginTrigger').addEventListener('click', handleAuthButtonClick);
document.getElementById('cartTrigger').addEventListener('click', openCartModal);

initInlineAuth();
initDigitalIndiaBackground();

if (state.token) {
  refreshHeaderState().then(() => {
    if (state.user) {
      showAppShell();
      render();
    } else {
      state.token = null;
      localStorage.removeItem('kk_token');
      showAuthGate();
    }
  });
} else {
  showAuthGate();
}
