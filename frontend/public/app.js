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
  if (!res.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`);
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
    if ((state.view === 'ops' || state.view === 'integrations') && !isAdmin) state.view = 'discover';
    if (state.view === 'partner' && !isStaff && !isAdmin) state.view = 'discover';
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === state.view));
  } catch {
    // offline handled on render
  }
}

/* ==================== PROPER LOGIN / REGISTER / OTP MODAL ==================== */
function openLoginModal() {
  if (state.token) {
    state.token = null;
    localStorage.removeItem('kk_token');
    api('/auth/logout', { method: 'POST' }).catch(() => {});
    showToast('Signed out');
    refreshHeaderState();
    return;
  }

  openModal(`
    <div class="row" style="margin-bottom:12px">
      <h2 style="margin:0">Account Sign In</h2>
      <button class="btn secondary sm" id="closeM">Close</button>
    </div>

    <div class="chips" style="margin-bottom:16px">
      <button class="chip active auth-tab" data-tab="login">Password Login</button>
      <button class="chip auth-tab" data-tab="register">Create Account</button>
      <button class="chip auth-tab" data-tab="otp">Mobile OTP</button>
    </div>

    <div id="tabLogin">
      <div class="field">
        <label>Email or Mobile Number</label>
        <input id="loginIdent" value="aarav@khanakhajana.in" placeholder="email or 10-digit phone" />
      </div>
      <div class="field">
        <label>Password</label>
        <input id="loginPass" type="password" value="Customer@123" placeholder="Enter password" />
      </div>
      <button class="btn" id="doLoginBtn" style="width:100%">Sign In</button>
      <div style="margin-top:14px;padding:12px;background:var(--canvas);border-radius:10px;border:1px solid var(--line)">
        <div style="font-size:11px;font-weight:800;color:var(--ink-secondary);margin-bottom:8px">QUICK DEMO ACCOUNTS (MYSQL SEEDED)</div>
        <div class="chips">
          <button class="chip sm quick-fill" data-e="aarav@khanakhajana.in" data-p="Customer@123">Customer</button>
          <button class="chip sm quick-fill" data-e="partner@khanakhajana.in" data-p="Partner@123">Partner</button>
          <button class="chip sm quick-fill" data-e="rider@khanakhajana.in" data-p="Rider@123">Rider</button>
          <button class="chip sm quick-fill" data-e="admin@khanakhajana.in" data-p="Admin@123">Ops Admin</button>
          <button class="chip sm quick-fill" data-e="superadmin@khanakhajana.in" data-p="" title="Type the super admin password, then the authenticator code">Super Admin (MFA)</button>
        </div>
        <p class="muted" style="margin:10px 0 0;font-size:12px">Super Admin needs its password plus a 6-digit code from an authenticator app (Google Authenticator, Authy, 1Password). Set it up from <code>Login_id.md</code>.</p>
      </div>
    </div>

    <div id="tabRegister" style="display:none">
      <div class="field"><label>Full Name</label><input id="regName" placeholder="e.g. Rohan Verma" /></div>
      <div class="field"><label>Email</label><input id="regEmail" type="email" placeholder="rohan@example.in" /></div>
      <div class="field"><label>Mobile Number (+91)</label><input id="regPhone" placeholder="9876500001" /></div>
      <div class="field"><label>Password (min 6 chars)</label><input id="regPass" type="password" placeholder="Create strong password" /></div>
      <div class="field">
        <label>Account Role</label>
        <select id="regRole">
          <option value="CUSTOMER">Customer</option>
          <option value="PARTNER_OWNER">Restaurant Partner</option>
          <option value="RIDER">Delivery Partner</option>
        </select>
      </div>
      <button class="btn" id="doRegisterBtn" style="width:100%">Create Account &amp; Sign In</button>
    </div>

    <div id="tabOtp" style="display:none">
      <div id="otpStep1">
        <div class="field"><label>Email Address or Mobile Number (+91)</label><input id="loginPhone" value="snssystem.gajendra@gmail.com" placeholder="you@gmail.com or 10-digit mobile" /></div>
        <button class="btn" id="sendOtpBtn" style="width:100%">Send 6-digit OTP</button>
      </div>
      <div id="otpStep2" style="display:none">
        <p id="otpHint" class="badge success" style="margin-bottom:12px"></p>
        <div class="field"><label>Enter 6-digit OTP</label><input id="loginCode" value="" placeholder="Enter 6-digit code" maxlength="6" /></div>
        <button class="btn" id="verifyOtpBtn" style="width:100%">Verify &amp; Sign In</button>
      </div>
    </div>
  `);

  document.getElementById('closeM').onclick = closeModal;

  document.querySelectorAll('.auth-tab').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.auth-tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      document.getElementById('tabLogin').style.display = tab === 'login' ? 'block' : 'none';
      document.getElementById('tabRegister').style.display = tab === 'register' ? 'block' : 'none';
      document.getElementById('tabOtp').style.display = tab === 'otp' ? 'block' : 'none';
    };
  });

  document.querySelectorAll('.quick-fill').forEach((btn) => {
    btn.onclick = () => {
      document.getElementById('loginIdent').value = btn.dataset.e;
      document.getElementById('loginPass').value = btn.dataset.p;
    };
  });

  const finishAuth = (res) => {
    state.token = res.accessToken;
    state.user = res.user;
    localStorage.setItem('kk_token', res.accessToken);
    showAppShell();
    closeModal();
    showToast(`Welcome, ${res.user.name}!`);
    refreshHeaderState();
    render();
  };

  const showMfaStep = (challengeId, message) => {
    document.getElementById('tabLogin').innerHTML = `
      <p class="badge success" style="margin-bottom:12px">${message || 'Enter the 6-digit code from your authenticator app.'}</p>
      <div class="field">
        <label>Authenticator code</label>
        <input id="mfaCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" />
      </div>
      <button class="btn" id="doMfaBtn" style="width:100%">Verify &amp; Sign In</button>
      <button class="btn secondary" id="mfaBackBtn" style="width:100%;margin-top:8px">Back</button>
    `;
    document.getElementById('mfaCode').focus();
    document.getElementById('doMfaBtn').onclick = async () => {
      try {
        const res = await api('/auth/mfa/verify', {
          method: 'POST',
          body: { challengeId, code: document.getElementById('mfaCode').value.trim() },
        });
        finishAuth(res);
      } catch (e) {
        showToast(e.message);
      }
    };
    document.getElementById('mfaBackBtn').onclick = () => openLoginModal();
  };

  document.getElementById('doLoginBtn').onclick = async () => {
    try {
      const res = await api('/auth/login', {
        method: 'POST',
        body: {
          identifier: document.getElementById('loginIdent').value,
          password: document.getElementById('loginPass').value,
        },
      });
      if (res.mfaRequired) {
        showMfaStep(res.challengeId, res.message);
        return;
      }
      finishAuth(res);
    } catch (e) {
      showToast(e.message);
    }
  };

  document.getElementById('doRegisterBtn').onclick = async () => {
    try {
      const res = await api('/auth/register', {
        method: 'POST',
        body: {
          name: document.getElementById('regName').value,
          email: document.getElementById('regEmail').value,
          phone: document.getElementById('regPhone').value,
          password: document.getElementById('regPass').value,
          role: document.getElementById('regRole').value,
        },
      });
      finishAuth(res);
    } catch (e) {
      showToast(e.message);
    }
  };

  let challengeId = null;
  document.getElementById('sendOtpBtn').onclick = async () => {
    try {
      const target = document.getElementById('loginPhone').value.trim();
      const res = await api('/auth/otp/request', {
        method: 'POST',
        body: target.includes('@') ? { email: target } : { phone: target },
      });
      challengeId = res.challengeId;
      document.getElementById('otpHint').textContent =
        res.channel === 'EMAIL'
          ? `OTP emailed to ${res.emailMasked}. Check your inbox.`
          : res.sandboxHint || 'OTP sent';
      document.getElementById('loginCode').value = res.channel === 'EMAIL' ? '' : '123456';
      document.getElementById('otpStep1').style.display = 'none';
      document.getElementById('otpStep2').style.display = 'block';
    } catch (e) {
      showToast(e.message);
    }
  };

  document.getElementById('verifyOtpBtn').onclick = async () => {
    try {
      const res = await api('/auth/otp/verify', {
        method: 'POST',
        body: { challengeId, code: document.getElementById('loginCode').value },
      });
      finishAuth(res);
    } catch (e) {
      showToast(e.message);
    }
  };
}

/* ==================== ADD NEW PLATFORM / CONNECTOR MODAL ==================== */
function openAddPlatformModal(outlets) {
  openModal(`
    <div class="row" style="margin-bottom:12px">
      <h2 style="margin:0">Connect a New Platform / Portal</h2>
      <button class="btn secondary sm" id="closeM">Close</button>
    </div>
    <p class="muted" style="margin-bottom:16px">
      Link a Khana Khajana POS, an independent restaurant website (e.g. WooCommerce / merchant API), or an authorized external food network (e.g. ONDC). Internal/private hosts are blocked for SSRF safety.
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
        <option value="FIRST_PARTY_POS">First-Party Khana Khajana POS / KOT</option>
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
}

async function renderPartner(root) {
  const [outlets, orders, connections] = await Promise.all([
    api('/partner/outlets', { user: 'u_partner_1' }),
    api('/partner/outlets/r1/orders', { user: 'u_partner_1' }),
    api('/partner/integrations/connections', { user: 'u_partner_1' }),
  ]);

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>Restaurant Partner Portal</h2>
        <p class="muted">Kitchen order fulfillment &amp; connected POS / website channels.</p>
      </div>
      <button class="btn" id="partnerAddPlatform">+ Add Platform / Portal</button>
    </div>

    <div class="section-head"><h2>Incoming &amp; Active Orders (Gwalior Zaika)</h2></div>
    <div class="grid">
      ${
        orders.length === 0
          ? '<div class="card card-pad"><p class="muted">No orders yet.</p></div>'
          : orders
              .map(
                (o) => `
        <div class="card card-pad">
          <div class="row"><strong>${o.publicRef} · ${formatINR(o.totalMinor)}</strong><span class="badge warning">${o.orderState}</span></div>
          <p class="muted">${o.lines.map((l) => `${l.quantity}× ${l.name}`).join(', ')}</p>
          <div class="row" style="margin-top:12px">
            ${o.orderState === 'SUBMITTED' ? `<button class="btn sm act-ord" data-id="${o.id}" data-act="accept">Accept</button><button class="btn danger sm act-ord" data-id="${o.id}" data-act="reject">Reject</button>` : ''}
            ${o.orderState === 'ACCEPTED' ? `<button class="btn sm act-ord" data-id="${o.id}" data-act="start-preparation">Start Preparing</button>` : ''}
            ${o.orderState === 'PREPARING' ? `<button class="btn sm act-ord" data-id="${o.id}" data-act="ready">Mark Ready</button>` : ''}
          </div>
        </div>`
              )
              .join('')
      }
    </div>

    <div class="section-head"><h2>Connected Platforms (${connections.length})</h2></div>
    <div class="grid">
      ${connections
        .map(
          (c) => `
        <div class="card card-pad">
          <div class="row"><strong>${c.providerName}</strong><span class="badge ${c.status === 'ACTIVE' ? 'success' : 'warning'}">${c.status}</span></div>
          <p class="muted">${c.outletName} · ${c.connectorClass}</p>
          <p class="muted">Endpoint: ${c.endpointHost}</p>
          <p class="muted">Capabilities: ${c.capabilities.join(', ')}</p>
          <div class="row" style="margin-top:12px">
            <button class="btn secondary sm sync-conn" data-id="${c.id}">Sync Catalog</button>
            ${c.status !== 'REVOKED' ? `<button class="btn danger sm revoke-conn" data-id="${c.id}">Revoke</button>` : ''}
          </div>
        </div>`
        )
        .join('')}
    </div>
  `;

  document.getElementById('partnerAddPlatform').onclick = () => openAddPlatformModal(outlets);
  document.querySelectorAll('.act-ord').forEach((b) => {
    b.onclick = async () => {
      try {
        await api(`/partner/orders/${b.dataset.id}/${b.dataset.act}`, { method: 'POST', user: 'u_partner_1', body: {} });
        showToast(`Order updated (${b.dataset.act})`);
        render();
      } catch (e) {
        showToast(e.message);
      }
    };
  });
  document.querySelectorAll('.sync-conn').forEach((b) => {
    b.onclick = async () => {
      try {
        const res = await api(`/partner/integrations/connections/${b.dataset.id}/sync`, { method: 'POST', user: 'u_partner_1' });
        showToast(`Synced ${res.syncedItems} items`);
        render();
      } catch (e) {
        showToast(e.message);
      }
    };
  });
  document.querySelectorAll('.revoke-conn').forEach((b) => {
    b.onclick = async () => {
      await api(`/partner/integrations/connections/${b.dataset.id}/revoke`, { method: 'POST', user: 'u_partner_1' });
      showToast('Connector revoked safely');
      render();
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

function switchView(view) {
  if ((view === 'ops' || view === 'integrations') && !state.user?.roles?.includes('OPS_ADMIN')) {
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
  try {
    if (state.view === 'discover') await renderDiscover(root);
    else if (state.view === 'dining') await renderDining(root);
    else if (state.view === 'orders') await renderOrders(root);
    else if (state.view === 'partner') await renderPartner(root);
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
document.getElementById('loginTrigger').addEventListener('click', openLoginModal);
document.getElementById('cartTrigger').addEventListener('click', openCartModal);
document.getElementById('gateLoginTrigger').addEventListener('click', openLoginModal);

refreshHeaderState();
openLoginModal();
