(() => {
  const DATA = window.TERAS_DATA;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';

  const fmt = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');
  const fmtInt = (n) => Math.round(n).toLocaleString('id-ID');
  const esc = (v) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const clock = () => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
  const initialsOf = (name) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };
  const dateToIndo = (iso) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return iso || '01 Des 2026';
    const idx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
    return `${parseInt(m[3], 10)} ${months[idx]} ${m[1]}`;
  };

  const isStandaloneTech = new URLSearchParams(location.search).get('view') === 'teknisi';
  if (isStandaloneTech) document.body.classList.add('view-teknisi');

  /* ---------- Mutable session state (resets cleanly on browser reload) ---------- */
  let store = DATA.createInitialStore();
  let authUser = isStandaloneTech ? { ...DATA.DEMO_ACCOUNTS.teknisi } : null;
  let selectedPreset = 'pengelola';
  let currentAssetKey = 'pmp1';
  let ticketFilter = 'all';
  let assetStatusFilter = 'all';
  let tixPrioFilter = 'all';
  let scheduleStatusFilter = 'all';
  let labStatusFilter = 'all';
  let activeTixTab = 'tickets';
  const techDraftPhotos = {};

  const LEVEL_BADGE = {
    ok: { cls: 'b-ok', dot: 'dot-ok', label: 'Normal' },
    warn: { cls: 'b-warn', dot: 'dot-warn', label: 'Perhatian' },
    crit: { cls: 'b-crit', dot: 'dot-crit', label: 'Perlu Inspeksi' },
    done: { cls: 'b-done', dot: 'dot-ok', label: 'Selesai' },
  };

  /* ---------- Toast notification ---------- */
  const toast = $('#toast');
  let toastTimer;
  const say = (msg, actionLabel = '', onAction = null) => {
    toast.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = msg;
    toast.appendChild(span);
    if (actionLabel && onAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-btn';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        toast.hidden = true;
        onAction();
      });
      toast.appendChild(btn);
    }
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 4500);
  };

  const downloadTextFile = (filename, content, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  /* ---------- Accessible Dialogs & Confirmation Modal ---------- */
  const attachLightDismiss = (dlg) => {
    if (!dlg) return;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dlg.addEventListener('click', (event) => {
        if (event.target !== dlg) return;
        const rect = dlg.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) dlg.close();
      });
    }
  };
  $$('dialog').forEach(attachLightDismiss);

  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-dialog]');
    if (closeBtn) {
      const dlg = $('#' + closeBtn.dataset.closeDialog);
      if (dlg && dlg.open) dlg.close();
    }
  });

  const confirmDlg = $('#confirm-dialog');
  const confirmOkBtn = $('#cf-ok');
  const confirmCancelBtn = $('#cf-cancel');
  let pendingConfirmAction = null;

  const openConfirm = ({ title, message, confirmLabel = 'Konfirmasi', danger = true, onConfirm }) => {
    $('#cf-title').textContent = title;
    $('#cf-desc').textContent = message;
    confirmOkBtn.textContent = confirmLabel;
    confirmOkBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';
    pendingConfirmAction = onConfirm;
    confirmDlg.showModal();
    confirmCancelBtn.focus();
  };

  confirmOkBtn.addEventListener('click', () => {
    const fn = pendingConfirmAction;
    pendingConfirmAction = null;
    confirmDlg.close();
    if (fn) fn();
  });

  const openPhotoModal = (ticket) => {
    $('#pd-title').textContent = `Bukti Foto: ${ticket.assetName}`;
    $('#pd-img').src = ticket.photoUrl || 'assets/foto-bearing-pompa.jpg';
    $('#pd-meta').textContent = `Diunggah ${ticket.tech || 'Teknisi Lapangan'} · ${ticket.photoTime || '21:48'} WIB · ${ticket.qr}`;
    $('#photo-dialog').showModal();
  };

  /* ---------- Authentication & Role Management ---------- */
  const loginView = $('#login-view');
  const appShell = $('#app-shell');
  const loginEmail = $('#login-email');
  const loginPass = $('#login-pass');
  const loginErr = $('#login-error');

  const fillLoginPreset = (roleKey) => {
    const acc = DATA.DEMO_ACCOUNTS[roleKey] || DATA.DEMO_ACCOUNTS.pengelola;
    selectedPreset = acc.id;
    loginEmail.value = acc.email;
    loginPass.value = acc.pass;
    loginErr.hidden = true;
    $$('[data-role-preset]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.rolePreset === acc.id));
    });
  };

  $$('[data-role-preset]').forEach((btn) => {
    btn.addEventListener('click', () => fillLoginPreset(btn.dataset.rolePreset));
  });

  $('#toggle-pass').addEventListener('click', (e) => {
    const show = loginPass.type === 'password';
    loginPass.type = show ? 'text' : 'password';
    e.currentTarget.setAttribute('aria-pressed', String(show));
    e.currentTarget.textContent = show ? 'Sembunyikan' : 'Lihat';
  });

  const updateUserBadge = () => {
    if (!authUser) return;
    $('#user-avatar').textContent = authUser.initials;
    $('#user-role-label').textContent = authUser.shortRole;
    $('#user-name-label').textContent = authUser.name.split(' ').slice(0, 2).join(' ');
  };

  const VALID_VIEWS = new Set(['dashboard', 'simulasi', 'aset', 'tiket', 'teknisi', 'kepatuhan']);
  const parseHash = () => {
    if (isStandaloneTech) return 'teknisi';
    const h = location.hash.replace(/^#/, '');
    return VALID_VIEWS.has(h) ? h : 'dashboard';
  };
  let view = parseHash();

  const enterApp = (targetView = null) => {
    loginView.hidden = true;
    appShell.hidden = false;
    updateUserBadge();
    renderAll();
    const desired = targetView || (VALID_VIEWS.has(location.hash.replace(/^#/, '')) ? parseHash() : authUser.landing);
    setView(desired);
    window.scrollTo(0, 0);
  };

  $('#login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = loginEmail.value.trim();
    const pass = loginPass.value.trim();
    if (!email || !pass) {
      loginErr.textContent = 'Isi email dan kata sandi demo terlebih dahulu, atau pilih salah satu peran di atas.';
      loginErr.hidden = false;
      return;
    }
    const matched = Object.values(DATA.DEMO_ACCOUNTS).find((a) => a.email.toLowerCase() === email.toLowerCase());
    const baseAcc = matched || DATA.DEMO_ACCOUNTS[selectedPreset] || DATA.DEMO_ACCOUNTS.pengelola;
    authUser = { ...baseAcc, email };
    loginErr.hidden = true;
    enterApp(authUser.landing);
  });

  const renderAccountModal = () => {
    if (!authUser) return;
    $('#acc-cur-avatar').textContent = authUser.initials;
    $('#acc-cur-name').textContent = authUser.name;
    $('#acc-cur-role').textContent = `${authUser.roleLabel} · ${authUser.email}`;
    $('#acc-role-list').innerHTML = Object.values(DATA.DEMO_ACCOUNTS)
      .map(
        (acc) => `
      <button type="button" class="acc-role-btn" data-switch-role="${esc(acc.id)}" aria-current="${String(acc.id === authUser.id)}">
        <div>
          <strong>${esc(acc.roleLabel)} (${esc(acc.name)})</strong>
          <small>${esc(acc.scope)}</small>
        </div>
        <span class="badge ${acc.id === authUser.id ? 'b-ok' : 'b-done'}">${acc.id === authUser.id ? 'Aktif' : 'Pilih'}</span>
      </button>`
      )
      .join('');
  };

  $('#open-account-btn').addEventListener('click', () => {
    renderAccountModal();
    $('#account-dialog').showModal();
  });

  $('#acc-role-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-switch-role]');
    if (!btn) return;
    const nextAcc = DATA.DEMO_ACCOUNTS[btn.dataset.switchRole];
    if (!nextAcc) return;
    authUser = { ...nextAcc };
    updateUserBadge();
    $('#account-dialog').close();
    setView(authUser.landing);
    say(`Peran aktif dialihkan ke ${authUser.roleLabel}.`);
  });

  $('#btn-reset-demo').addEventListener('click', () => {
    openConfirm({
      title: 'Reset Data Demo ke Kondisi Awal?',
      message: 'Seluruh perubahan aset, tiket, jadwal backwash, dan log uji lab selama sesi ini akan dikembalikan ke data awal klaster Griya Harmoni.',
      confirmLabel: 'Reset Data',
      danger: true,
      onConfirm: () => {
        store = DATA.createInitialStore();
        currentAssetKey = 'pmp1';
        ticketFilter = 'all';
        assetStatusFilter = 'all';
        tixPrioFilter = 'all';
        scheduleStatusFilter = 'all';
        labStatusFilter = 'all';
        if ($('#account-dialog').open) $('#account-dialog').close();
        renderAll();
        say('Seluruh data demo dikembalikan ke kondisi awal.');
      },
    });
  });

  $('#btn-logout').addEventListener('click', () => {
    openConfirm({
      title: 'Keluar ke Halaman Login?',
      message: `Anda akan keluar dari sesi ${authUser ? authUser.roleLabel : 'aktif'}. Data yang belum direset tetap tersimpan hingga halaman dimuat ulang.`,
      confirmLabel: 'Keluar',
      danger: true,
      onConfirm: () => {
        if ($('#account-dialog').open) $('#account-dialog').close();
        authUser = null;
        appShell.hidden = true;
        loginView.hidden = false;
        fillLoginPreset(selectedPreset);
        say('Anda telah keluar ke halaman login.');
      },
    });
  });

  /* ---------- Interactive SVG Telemetry Chart ---------- */
  const svg = $('#chart');
  const tip = $('#tip');
  const W = 960, H = 400, L = 46, R = 64, T = 16, B = 28;
  const hhmm = (t) => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  const chartState = { assetId: 'ASSET-PMP-001', range: 24, showArus: true, showGetar: true, slice: [] };
  let curLine = null;
  let activeProfile = DATA.TELEMETRY_PROFILES['ASSET-PMP-001'];

  const ya = (a) => T + (1 - (a - activeProfile.aMin) / (activeProfile.aMax - activeProfile.aMin)) * (H - T - B);
  const yv = (v) => T + (1 - (v - activeProfile.vMin) / (activeProfile.vMax - activeProfile.vMin)) * (H - T - B);

  const svgEl = (n, attrs, txt) => {
    const e = document.createElementNS(NS, n);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (txt != null) e.textContent = txt;
    svg.appendChild(e);
    return e;
  };

  const renderSensors = () => {
    const grid = $('#sensor-grid');
    grid.innerHTML = activeProfile.sensors
      .map((s) => {
        const cls = s.status === 'crit' ? 'sensor s-crit' : s.status === 'warn' ? 'sensor s-warn' : 'sensor';
        const b = LEVEL_BADGE[s.status] || LEVEL_BADGE.ok;
        return `
        <button type="button" class="${cls}" data-goto-comp="${esc(s.comp)}" title="Lihat parameter ${esc(s.name)} di Simulasi 3D">
          <span class="s-head"><span class="s-name">${esc(s.name)}</span><span class="s-3d" aria-hidden="true">3D ›</span></span>
          <span class="s-hw">${esc(s.hw)}</span>
          <span class="s-val">${esc(s.val)} <small>${esc(s.unit)}</small></span>
          <span class="badge ${b.cls}"><span class="dot ${b.dot}" aria-hidden="true"></span>${b.label}</span>
        </button>`;
      })
      .join('');
  };

  const renderChart = () => {
    activeProfile = DATA.TELEMETRY_PROFILES[chartState.assetId] || DATA.TELEMETRY_PROFILES['ASSET-PMP-001'];
    const p = activeProfile;
    const rangeLabel = chartState.range === 6 ? '6 jam terakhir' : '24 jam terakhir';
    $('#chart-sub').innerHTML = `${esc(p.label)} · ${esc(p.qr)} · <span id="chart-range-label">${rangeLabel}</span>`;
    $('#chart-thr-label').textContent = `Ambang Peringatan (${fmt(p.thr, 1)} A)`;
    const b = LEVEL_BADGE[p.status] || LEVEL_BADGE.ok;
    const chartBadge = $('#chart-badge');
    chartBadge.className = 'badge ' + b.cls;
    chartBadge.innerHTML = `<span class="dot ${b.dot}" aria-hidden="true"></span>${b.label}`;

    svg.innerHTML = '';
    const full = p.points;
    const count = chartState.range === 6 ? 37 : full.length;
    const data = full.slice(full.length - count);
    chartState.slice = data;

    const x = (i) => L + (i / (data.length - 1)) * (W - L - R);
    const path = (fn, key) => data.map((d, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + fn(d[key]).toFixed(1)).join('');

    const aStep = p.aMax - p.aMin > 5 ? 2 : 1;
    for (let a = p.aMin; a <= p.aMax; a += aStep) {
      svgEl('line', { x1: L, x2: W - R, y1: ya(a), y2: ya(a), stroke: '#E2E8F0', 'stroke-width': 1 });
      svgEl('text', { x: L - 8, y: ya(a) + 4, 'text-anchor': 'end' }, a + ' A');
    }
    const vStep = p.vMax > 6 ? 2 : 2;
    for (let v = p.vMin; v <= p.vMax; v += vStep) {
      svgEl('text', { x: W - R + 8, y: yv(v) + 4 }, v + ' mm/s');
    }

    const stepMin = chartState.range === 6 ? 60 : 240;
    data.forEach((d, i) => {
      const hit = chartState.range === 6 ? d.t % stepMin === 0 : d.t % stepMin === 120;
      if (hit) {
        svgEl('line', { x1: x(i), x2: x(i), y1: H - B, y2: H - B + 5, stroke: '#94A3B8' });
        svgEl('text', { x: x(i), y: H - 7, 'text-anchor': 'middle' }, hhmm(d.t));
      }
    });

    if (chartState.showArus) {
      svgEl('path', { d: path(ya, 'a') + `L${x(data.length - 1)} ${H - B}L${x(0)} ${H - B}Z`, fill: '#0066CC', 'fill-opacity': 0.08 });
    }
    svgEl('line', { x1: L, x2: W - R, y1: ya(p.thr), y2: ya(p.thr), stroke: '#F59E0B', 'stroke-width': 2, 'stroke-dasharray': '7 5' });
    svgEl('rect', { x: L + 8, y: Math.max(T + 2, ya(p.thr) - 25), width: 176, height: 21, rx: 4, fill: '#FFF7E6', stroke: '#F59E0B' });
    svgEl('text', { x: L + 16, y: Math.max(T + 16, ya(p.thr) - 11), style: 'fill:#8A5300;font-weight:700' }, `Ambang Peringatan (${fmt(p.thr, 1)} A)`);

    const lastPt = data[data.length - 1];
    if (chartState.showGetar) {
      svgEl('path', { d: path(yv, 'v'), fill: 'none', stroke: '#0F294A', 'stroke-width': 2.1, 'stroke-linejoin': 'round' });
      svgEl('circle', { cx: x(data.length - 1), cy: yv(lastPt.v), r: 4.5, fill: '#0F294A', stroke: '#fff', 'stroke-width': 2 });
    }
    if (chartState.showArus) {
      svgEl('path', { d: path(ya, 'a'), fill: 'none', stroke: '#0066CC', 'stroke-width': 2.75, 'stroke-linejoin': 'round' });
      const alertIdx = data.findIndex((d, i) => d.a >= p.thr && data.slice(i).every((pt) => pt.a >= p.thr - 0.12));
      if (alertIdx >= 0 && p.alertPrefix) {
        const ax = x(alertIdx);
        const isCrit = p.status === 'crit';
        const markerHex = isCrit ? '#EF4444' : '#F59E0B';
        const markerInk = isCrit ? '#B91C1C' : '#8A5300';
        svgEl('line', { x1: ax, x2: ax, y1: T, y2: H - B, stroke: markerHex, 'stroke-width': 1.5 });
        svgEl('circle', { cx: ax, cy: ya(data[alertIdx].a), r: 6, fill: markerHex, stroke: '#fff', 'stroke-width': 2 });
        const lx = Math.max(L + 8, Math.min(W - R - 216, ax - 214));
        svgEl('rect', { x: lx, y: T + 6, width: 206, height: 40, rx: 4, fill: '#fff', stroke: '#E2E8F0' });
        svgEl('text', { x: lx + 10, y: T + 23, style: `fill:${markerInk};font-weight:700` }, p.alertPrefix + hhmm(data[alertIdx].t));
        svgEl('text', { x: lx + 10, y: T + 39 }, p.alertSub);
      }
      svgEl('circle', { cx: x(data.length - 1), cy: ya(lastPt.a), r: 5, fill: '#0066CC', stroke: '#fff', 'stroke-width': 2 });
    }

    curLine = svgEl('line', { y1: T, y2: H - B, stroke: '#0F294A', 'stroke-width': 1, 'stroke-opacity': 0.5, visibility: 'hidden' });
    hideTip();
    renderSensors();
  };

  const showAt = (i) => {
    const data = chartState.slice;
    if (!data.length) return;
    i = Math.max(0, Math.min(data.length - 1, i));
    const d = data[i];
    const xPos = L + (i / (data.length - 1)) * (W - L - R);
    curLine.setAttribute('x1', xPos);
    curLine.setAttribute('x2', xPos);
    curLine.setAttribute('visibility', 'visible');
    const over = d.a >= activeProfile.thr;
    const lines = [`<b>${hhmm(d.t)}</b>`];
    if (chartState.showArus) lines.push(`Arus ${fmt(d.a, 2)} A${over ? ' (di atas ambang)' : ''}`);
    if (chartState.showGetar) lines.push(`Getaran ${fmt(d.v, 2)} mm/s`);
    tip.innerHTML = lines.join('<br>');
    const box = svg.getBoundingClientRect();
    const wrap = svg.parentElement.getBoundingClientRect();
    const rawLeft = box.left - wrap.left + (xPos / W) * box.width;
    tip.style.left = Math.max(76, Math.min(wrap.width - 76, rawLeft)) + 'px';
    const yVal = chartState.showArus ? ya(d.a) : yv(d.v);
    tip.style.top = Math.max(46, box.top - wrap.top + (yVal / H) * box.height - 10) + 'px';
    tip.hidden = false;
    svg.dataset.i = i;
  };
  const hideTip = () => {
    tip.hidden = true;
    if (curLine) curLine.setAttribute('visibility', 'hidden');
  };
  const scrubPointer = (e) => {
    const box = svg.getBoundingClientRect();
    if (!box.width) return;
    const ratio = (((e.clientX - box.left) / box.width) * W - L) / (W - L - R);
    showAt(Math.round(ratio * (chartState.slice.length - 1)));
  };

  svg.addEventListener('pointerdown', scrubPointer);
  svg.addEventListener('pointermove', scrubPointer);
  svg.addEventListener('mouseleave', hideTip);
  svg.addEventListener('blur', hideTip);
  svg.addEventListener('keydown', (e) => {
    const maxI = chartState.slice.length - 1;
    const i = svg.dataset.i ? +svg.dataset.i : maxI;
    if (e.key === 'ArrowLeft') { showAt(i - 2); e.preventDefault(); }
    if (e.key === 'ArrowRight') { showAt(i + 2); e.preventDefault(); }
    if (e.key === 'Escape') hideTip();
  });

  $('#chart-asset-select').addEventListener('change', (e) => {
    chartState.assetId = e.target.value;
    renderChart();
  });
  $$('[data-range]').forEach((b) => {
    b.addEventListener('click', () => {
      chartState.range = Number(b.dataset.range);
      $$('[data-range]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
      renderChart();
    });
  });
  $$('[data-series]').forEach((b) => {
    b.addEventListener('click', () => {
      const key = b.dataset.series === 'arus' ? 'showArus' : 'showGetar';
      const other = key === 'showArus' ? 'showGetar' : 'showArus';
      if (chartState[key] && !chartState[other]) {
        say('Minimal satu garis sensor harus tetap aktif.');
        return;
      }
      chartState[key] = !chartState[key];
      b.setAttribute('aria-pressed', String(chartState[key]));
      renderChart();
    });
  });

  $('#sensor-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-goto-comp]');
    if (btn) setView('simulasi', btn.dataset.gotoComp);
  });

  /* ---------- KPIs & Live Counts ---------- */
  const renderKpis = () => {
    const assets = store.assets;
    const okCount = assets.filter((a) => a.status === 'ok').length;
    const warnCount = assets.filter((a) => a.status === 'warn').length;
    const critCount = assets.filter((a) => a.status === 'crit').length;

    $('#kpi-asset-total').textContent = String(assets.length);
    $('#nav-asset-pill').textContent = String(assets.length);
    $('#kpi-ok-count').textContent = String(okCount);
    $('#kpi-warn-count').textContent = String(warnCount);
    $('#kpi-crit-count').textContent = String(critCount);

    const hBar = $('#kpi-health-bar');
    hBar.setAttribute('aria-label', `${okCount} Normal, ${warnCount} Perhatian, ${critCount} Perlu Inspeksi`);
    hBar.innerHTML = `<span class="seg s-ok" style="flex:${Math.max(okCount, 0.2)}"></span><span class="seg s-warn" style="flex:${Math.max(warnCount, 0.2)}"></span><span class="seg s-crit" style="flex:${Math.max(critCount, 0.2)}"></span>`;

    const activeTickets = store.tickets.filter((t) => t.stage < 4);
    const verifyCount = activeTickets.filter((t) => t.stage === 3).length;
    const bwDue = store.schedules.filter((s) => s.status === 'Jatuh Tempo').length;

    $('#kpi-tickets').textContent = String(activeTickets.length);
    $('#nav-tix-pill').textContent = String(activeTickets.length);
    $('#tab-tix-count').textContent = String(store.tickets.length);
    $('#tab-sch-count').textContent = String(store.schedules.length);
    $('#kpi-verify').textContent = String(verifyCount);
    $('#kpi-bw-due').textContent = String(bwDue);

    const reuse = DATA.computeReuseSavings(store.reuseCalc.residents, store.reuseCalc.reusePct);
    const sortedLabs = [...store.labLogs].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const latestEval = sortedLabs.length ? DATA.evaluateLabCompliance(sortedLabs[0]) : { compliant: true };

    $('#kpi-reuse-daily').textContent = fmtInt(reuse.dailyReuseL);
    const labOk = latestEval.compliant;
    const noteEl = $('#kpi-reuse-note');
    noteEl.className = labOk ? 'kpi-note good' : 'kpi-note bad';
    noteEl.innerHTML = `${fmt(reuse.monthlyM3, 1)} m³/bln reuse · 0,42 kWh/m³ · <span id="kpi-lab-status">${labOk ? 'Patuh Permen 11/2025' : 'Cek Deviasi Baku Mutu'}</span>`;
    $('#nav-lab-dot').className = 'dot ' + (labOk ? 'dot-ok' : 'dot-crit');
  };

  /* ---------- Ticket Card Renderer (Shared between Dashboard Queue & Full Tickets Tab) ---------- */
  const CHAIN_LABELS = ['Deteksi Sensor', 'Checklist Digital', 'Bukti Foto', 'Verifikasi'];
  const sortTickets = (list) =>
    [...list].sort((a, b) => {
      const doneDiff = (a.stage === 4 ? 1 : 0) - (b.stage === 4 ? 1 : 0);
      if (doneDiff !== 0) return doneDiff;
      const pWeight = (t) => (t.level === 'crit' ? 0 : 1);
      if (pWeight(a) !== pWeight(b)) return pWeight(a) - pWeight(b);
      return b.stage - a.stage;
    });

  const ticketChainHtml = (stage) => {
    return `<ol class="chain" aria-label="Rantai tindakan">${CHAIN_LABELS.map((lbl, idx) => {
      const cls = stage >= 4 || idx < stage ? 'done' : idx === stage ? 'now' : '';
      return `<li class="${cls}">${lbl}</li>`;
    }).join('')}</ol>`;
  };

  const renderTicketCard = (t, fullMode = false) => {
    const isDone = t.stage >= 4;
    const badgeInfo = isDone ? LEVEL_BADGE.done : LEVEL_BADGE[t.level] || LEVEL_BADGE.warn;
    const ini = t.tech ? initialsOf(t.tech) : '?';
    const metaText = t.tech ? `Teknisi: ${esc(t.tech)} · Terdeteksi ${esc(t.detectedAt)}` : `Belum ditugaskan · Terdeteksi ${esc(t.detectedAt)}`;
    const cardCls = isDone ? 'ticket' : t.level === 'crit' ? 'ticket t-crit' : 'ticket t-warn';

    let bodyActions = '';
    if (t.photoUrl && !fullMode) {
      bodyActions = `
        <div class="proof">
          <button type="button" class="thumb" data-act="photo" data-tid="${esc(t.id)}" aria-label="Buka foto bukti ${esc(t.assetName)}">
            <img src="${esc(t.photoUrl)}" alt="Foto bukti ${esc(t.assetName)}" width="1200" height="896">
            <span class="thumb-badge">Foto ${esc(t.photoTime || '21:48')}</span>
          </button>
          <div class="proof-side">
            <p class="t-status">Status: <b>${esc(t.statusText)}</b></p>
            <button type="button" class="btn btn-primary btn-sm" data-act="verify" data-tid="${esc(t.id)}" ${isDone ? 'disabled' : ''}>${isDone ? 'Tiket Ditutup' : 'Verifikasi & Tutup Tiket'}</button>
          </div>
        </div>`;
    } else {
      const actionButtons = [];
      if (t.photoUrl) {
        actionButtons.push(`<button type="button" class="btn btn-ghost btn-sm" data-act="photo" data-tid="${esc(t.id)}">Lihat Foto</button>`);
      }
      if (!t.tech && !isDone) {
        actionButtons.push(`<button type="button" class="btn btn-ghost btn-sm" data-act="assign" data-tid="${esc(t.id)}">Tugaskan Sofia I.</button>`);
      } else if (!isDone && t.stage < 3) {
        actionButtons.push(`<button type="button" class="btn btn-ghost btn-sm" data-act="open-tech" data-tid="${esc(t.id)}">Buka Checklist</button>`);
      }
      if (!isDone && t.stage === 3) {
        actionButtons.push(`<button type="button" class="btn btn-primary btn-sm" data-act="verify" data-tid="${esc(t.id)}">Verifikasi &amp; Tutup Tiket</button>`);
      }
      if (isDone && fullMode) {
        actionButtons.push(`<button type="button" class="btn btn-ghost btn-sm" data-act="reopen" data-tid="${esc(t.id)}">Buka Kembali</button>`);
      }
      if (fullMode) {
        actionButtons.push(`<button type="button" class="btn btn-ghost btn-sm" data-act="edit-tix" data-tid="${esc(t.id)}">Edit</button>`);
        actionButtons.push(`<button type="button" class="btn btn-ghost btn-sm btn-del" data-act="del-tix" data-tid="${esc(t.id)}">Hapus</button>`);
      }
      bodyActions = `
        <div class="t-foot">
          <p class="t-status">Status: <b>${esc(t.statusText)}</b></p>
          <div class="t-btns">${actionButtons.join('')}</div>
        </div>`;
    }

    return `
      <li class="${cardCls}${fullMode ? ' card ticket-crud-card' : ''}" data-tid="${esc(t.id)}" data-level="${isDone ? 'done' : esc(t.level)}">
        <div class="t-top">
          <span class="badge ${badgeInfo.cls}"><span class="dot ${badgeInfo.dot}" aria-hidden="true"></span>${badgeInfo.label}</span>
          <span class="t-id">${esc(t.id)} · ${esc(t.qr)}</span>
        </div>
        <h3>${esc(t.assetName)}: ${esc(t.title)}</h3>
        <p class="t-meta"><span class="avatar ${t.tech ? '' : 'avatar-empty'}" aria-hidden="true">${esc(ini)}</span>${metaText}</p>
        ${ticketChainHtml(t.stage)}
        ${fullMode && t.notes ? `<p class="tc-notes">${esc(t.notes)}</p>` : ''}
        ${bodyActions}
      </li>`;
  };

  const renderDashboardTickets = () => {
    const sorted = sortTickets(store.tickets);
    const critCount = sorted.filter((t) => t.stage < 4 && t.level === 'crit').length;
    const warnCount = sorted.filter((t) => t.stage < 4 && t.level === 'warn').length;
    $('#fc-all').textContent = String(sorted.length);
    $('#fc-crit').textContent = String(critCount);
    $('#fc-warn').textContent = String(warnCount);

    const filtered = sorted.filter((t) => {
      if (ticketFilter === 'all') return true;
      if (t.stage >= 4) return false;
      return t.level === ticketFilter;
    });

    const preview = filtered.slice(0, 3);
    const listEl = $('#ticket-list');
    listEl.innerHTML = preview.map((t) => renderTicketCard(t, false)).join('');
    $('#tix-empty').hidden = preview.length > 0;
  };

  /* ---------- Ticket Actions Handler (Delegated across Dashboard & #tiket) ---------- */
  const handleTicketAction = (btn) => {
    const act = btn.dataset.act;
    const tid = btn.dataset.tid;
    const ticket = store.tickets.find((t) => t.id === tid);
    if (!ticket) return;

    if (act === 'photo') {
      openPhotoModal(ticket);
    } else if (act === 'open-tech') {
      const asset = store.assets.find((a) => a.qr === ticket.qr || a.id === ticket.assetKey);
      if (asset) loadTechAsset(asset.id);
      setView('teknisi');
    } else if (act === 'assign') {
      ticket.tech = 'Sofia I.';
      ticket.stage = Math.max(1, ticket.stage);
      ticket.statusText = 'Checklist Sedang Diisi';
      renderAll();
      say(`Tiket ${ticket.id} ditugaskan ke Sofia I.`);
    } else if (act === 'verify') {
      const prev = { stage: ticket.stage, statusText: ticket.statusText, closedAt: ticket.closedAt };
      ticket.stage = 4;
      ticket.closedAt = clock();
      ticket.statusText = `Terverifikasi & Ditutup ${ticket.closedAt}`;
      renderAll();
      say(`Tiket ${ticket.id} diverifikasi dan ditutup.`, 'Urungkan', () => {
        ticket.stage = prev.stage;
        ticket.statusText = prev.statusText;
        ticket.closedAt = prev.closedAt;
        renderAll();
        say(`Verifikasi tiket ${ticket.id} dibatalkan.`);
      });
    } else if (act === 'reopen') {
      ticket.stage = ticket.photoUrl ? 3 : 1;
      ticket.closedAt = '';
      ticket.statusText = ticket.photoUrl ? 'Bukti Foto Diunggah (Perlu Verifikasi)' : 'Menunggu Inspeksi Lapangan';
      renderAll();
      say(`Tiket ${ticket.id} dibuka kembali.`);
    } else if (act === 'edit-tix') {
      openTicketModal(ticket.id);
    } else if (act === 'del-tix') {
      openConfirm({
        title: `Hapus Tiket ${ticket.id}?`,
        message: `Tiket "${ticket.assetName}: ${ticket.title}" akan dihapus dari antrean kerja sesi ini.`,
        confirmLabel: 'Hapus Tiket',
        danger: true,
        onConfirm: () => {
          store.tickets = store.tickets.filter((x) => x.id !== ticket.id);
          renderAll();
          say(`Tiket ${ticket.id} dihapus.`);
        },
      });
    }
  };

  $('#ticket-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (btn) handleTicketAction(btn);
  });
  $('#full-ticket-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (btn) handleTicketAction(btn);
  });

  $$('[data-tfilter]').forEach((b) => {
    b.addEventListener('click', () => {
      ticketFilter = b.dataset.tfilter;
      $$('[data-tfilter]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
      renderDashboardTickets();
    });
  });

  $$('[data-quick-filter]').forEach((b) => {
    b.addEventListener('click', () => {
      const target = b.dataset.quickFilter;
      const btn = $(`[data-tfilter="${target}"]`);
      if (btn) btn.click();
      if (innerWidth < 1120) $('#queue-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  /* ---------- Simulation 3D / PFD -> Live Ticket Intake ---------- */
  document.addEventListener('teras:create-ticket', (e) => {
    const { level, compTitle, summary, qr } = e.detail;
    const asset = store.assets.find((a) => a.qr === qr);
    const id = 'TKT-SIM-' + qr.slice(-3);
    const existing = store.tickets.find((t) => t.id === id);
    const mappedLevel = level === 2 ? 'crit' : 'warn';

    if (existing) {
      existing.title = summary;
      existing.level = mappedLevel;
      existing.stage = 1;
      existing.statusText = 'Menunggu Inspeksi Lapangan';
      existing.detectedAt = clock();
      existing.notes = 'Diperbarui dari Simulasi 3D / PFD TERAS.';
    } else {
      store.tickets.unshift({
        id,
        assetKey: asset ? asset.id : 'pmp1',
        qr,
        assetName: compTitle,
        title: summary,
        level: mappedLevel,
        stage: 1,
        tech: 'Rivaldi G.',
        detectedAt: clock(),
        statusText: 'Menunggu Inspeksi Lapangan',
        notes: 'Dibuat otomatis dari anomali Simulasi 3D / Skema PFD STP.',
        photoUrl: '',
        photoTime: '',
        closedAt: '',
      });
    }
    renderAll();
    say(`Tiket ${id} dibuat di Antrean Tindakan.`, 'Lihat Tiket', () => setView('tiket'));
  });

  /* ---------- Asset Registry CRUD (#aset) ---------- */
  const populateCategoryOptions = () => {
    const filterSel = $('#asset-cat-filter');
    const modalSel = $('#af-category');
    const opts = DATA.ASSET_CATEGORIES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    filterSel.innerHTML = `<option value="all">Semua Kategori</option>${opts}`;
    modalSel.innerHTML = opts;
  };
  populateCategoryOptions();

  const renderAssetsView = () => {
    const q = $('#asset-search').value.trim().toLowerCase();
    const cat = $('#asset-cat-filter').value;
    const filtered = store.assets.filter((a) => {
      if (assetStatusFilter !== 'all' && a.status !== assetStatusFilter) return false;
      if (cat !== 'all' && a.category !== cat) return false;
      if (q) {
        const hay = `${a.qr} ${a.name} ${a.category} ${a.location} ${a.nodeId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const wrap = $('#assets-table-wrap');
    const empty = $('#assets-empty');
    if (!filtered.length) {
      wrap.innerHTML = '';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    wrap.innerHTML = `
      <table class="resp-table">
        <thead>
          <tr>
            <th>Kode QR</th>
            <th>Unit Aset &amp; Lokasi</th>
            <th>Kategori</th>
            <th>Node ESP32</th>
            <th>Telemetri / Ambang</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((a) => {
              const b = LEVEL_BADGE[a.status] || LEVEL_BADGE.ok;
              return `
              <tr>
                <td data-label="Kode QR"><span class="qr-code-tag">${esc(a.qr)}</span></td>
                <td data-label="Unit Aset"><strong>${esc(a.name)}</strong><span class="cell-sub">${esc(a.location)}</span></td>
                <td data-label="Kategori">${esc(a.category)}</td>
                <td data-label="Node ESP32">${esc(a.nodeId)}</td>
                <td data-label="Telemetri">${esc(a.metricSummary)}<span class="cell-sub">Ambang arus: ${fmt(a.arusThr, 1)} A</span></td>
                <td data-label="Status"><span class="badge ${b.cls}"><span class="dot ${b.dot}" aria-hidden="true"></span>${b.label}</span></td>
                <td data-label="Aksi">
                  <div class="row-actions">
                    <button type="button" class="btn btn-ghost btn-sm" data-asset-act="detail" data-aid="${esc(a.id)}">Detail &amp; QR</button>
                    <button type="button" class="btn btn-ghost btn-sm" data-asset-act="edit" data-aid="${esc(a.id)}">Edit</button>
                    <button type="button" class="btn btn-ghost btn-sm btn-del" data-asset-act="del" data-aid="${esc(a.id)}">Hapus</button>
                  </div>
                </td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`;
  };

  const openAssetModal = (assetId = null) => {
    const asset = assetId ? store.assets.find((a) => a.id === assetId) : null;
    $('#asset-dlg-title').textContent = asset ? `Edit Aset: ${asset.qr}` : 'Tambah Aset Baru';
    $('#af-id').value = asset ? asset.id : '';
    $('#af-qr').value = asset ? asset.qr : `ASSET-STP-${String(store.assets.length + 1).padStart(3, '0')}`;
    $('#af-name').value = asset ? asset.name : '';
    $('#af-category').value = asset ? asset.category : DATA.ASSET_CATEGORIES[0];
    $('#af-status').value = asset ? asset.status : 'ok';
    $('#af-location').value = asset ? asset.location : '';
    $('#af-node').value = asset ? asset.nodeId : `ESP32-NODE-0${Math.min(9, store.assets.length + 1)}`;
    $('#af-arus').value = asset ? asset.arus : '6.8';
    $('#af-thr').value = asset ? asset.arusThr : '9.5';
    $('#af-notes').value = asset ? asset.notes : '';
    $('#asset-dialog').showModal();
  };

  let inspectedAssetId = null;
  const openAssetDetail = (assetId) => {
    const asset = store.assets.find((a) => a.id === assetId);
    if (!asset) return;
    inspectedAssetId = asset.id;
    const b = LEVEL_BADGE[asset.status] || LEVEL_BADGE.ok;
    const relTickets = store.tickets.filter((t) => t.qr === asset.qr && t.stage < 4).length;

    $('#ad-qr-svg').innerHTML = DATA.renderQrSvg(asset.qr);
    $('#ad-qr-code').textContent = asset.qr;
    $('#ad-badge').className = 'badge ' + b.cls;
    $('#ad-badge').innerHTML = `<span class="dot ${b.dot}" aria-hidden="true"></span>${b.label}`;
    $('#ad-node').textContent = asset.nodeId;
    $('#ad-name').textContent = asset.name;
    $('#ad-loc').textContent = asset.location;
    $('#ad-cat').textContent = asset.category;
    $('#ad-metric').textContent = asset.metricSummary;
    $('#ad-thr').textContent = `${fmt(asset.arusThr, 1)} A`;
    $('#ad-tickets').textContent = relTickets ? `${relTickets} tiket aktif` : 'Tidak ada tiket aktif';
    $('#ad-notes').textContent = asset.notes || 'Tidak ada catatan khusus.';
    $('#asset-detail-dialog').showModal();
  };

  $('#ad-download-qr').addEventListener('click', () => {
    const asset = store.assets.find((a) => a.id === inspectedAssetId);
    if (!asset) return;
    downloadTextFile(`${asset.qr.toLowerCase()}.svg`, DATA.renderQrSvg(asset.qr), 'image/svg+xml;charset=utf-8');
    say(`Stiker QR ${asset.qr}.svg diunduh.`);
  });
  $('#ad-open-edit').addEventListener('click', () => {
    $('#asset-detail-dialog').close();
    if (inspectedAssetId) openAssetModal(inspectedAssetId);
  });
  $('#ad-open-tech').addEventListener('click', () => {
    $('#asset-detail-dialog').close();
    if (inspectedAssetId) loadTechAsset(inspectedAssetId);
    setView('teknisi');
  });

  $('#btn-add-asset').addEventListener('click', () => openAssetModal(null));
  $('#asset-search').addEventListener('input', renderAssetsView);
  $('#asset-cat-filter').addEventListener('change', renderAssetsView);
  $$('[data-afilter]').forEach((b) => {
    b.addEventListener('click', () => {
      assetStatusFilter = b.dataset.afilter;
      $$('[data-afilter]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
      renderAssetsView();
    });
  });
  $('#asset-reset-filter').addEventListener('click', () => {
    $('#asset-search').value = '';
    $('#asset-cat-filter').value = 'all';
    assetStatusFilter = 'all';
    $$('[data-afilter]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.afilter === 'all')));
    renderAssetsView();
  });

  $('#assets-table-wrap').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-asset-act]');
    if (!btn) return;
    const aid = btn.dataset.aid;
    const act = btn.dataset.assetAct;
    const asset = store.assets.find((a) => a.id === aid);
    if (!asset) return;
    if (act === 'detail') openAssetDetail(aid);
    else if (act === 'edit') openAssetModal(aid);
    else if (act === 'del') {
      openConfirm({
        title: `Hapus Aset ${asset.qr}?`,
        message: `Unit "${asset.name}" di ${asset.location} akan dihapus dari daftar aset terpantau.`,
        confirmLabel: 'Hapus Aset',
        danger: true,
        onConfirm: () => {
          store.assets = store.assets.filter((x) => x.id !== aid);
          if (currentAssetKey === aid && store.assets.length) currentAssetKey = store.assets[0].id;
          renderAll();
          say(`Aset ${asset.qr} dihapus.`);
        },
      });
    }
  });

  $('#asset-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('#af-id').value.trim();
    const qr = $('#af-qr').value.trim().toUpperCase();
    const name = $('#af-name').value.trim();
    const category = $('#af-category').value;
    const status = $('#af-status').value;
    const location = $('#af-location').value.trim();
    const nodeId = $('#af-node').value.trim().toUpperCase();
    const arus = parseFloat($('#af-arus').value) || 6.5;
    const arusThr = parseFloat($('#af-thr').value) || 9.5;
    const notes = $('#af-notes').value.trim();
    const metricSummary = `${fmt(arus, 1)} A · Ambang ${fmt(arusThr, 1)} A`;

    if (id) {
      const existing = store.assets.find((a) => a.id === id);
      if (existing) {
        const oldQr = existing.qr;
        Object.assign(existing, { qr, name, category, status, location, nodeId, arus, arusThr, metricSummary, notes });
        store.tickets.forEach((t) => {
          if (t.assetKey === existing.id || t.qr === oldQr) {
            t.qr = qr;
            t.assetName = name;
          }
        });
      }
      say(`Perubahan aset ${qr} disimpan.`);
    } else {
      const newId = 'ast_' + Date.now().toString(36);
      store.assets.unshift({
        id: newId,
        qr,
        name,
        category,
        location,
        nodeId,
        status,
        arus,
        arusThr,
        getar: 2.0,
        suhu: 45.0,
        tekan: 3.0,
        metricSummary,
        notes,
        checks: [
          ['Periksa kelistrikan & pembacaan sensor PZEM-004T', true],
          ['Cek getaran, suara mekanis, dan kebocoran sambungan', false],
          ['Pastikan label stiker QR aset terbaca jelas', false],
          ['Verifikasi status sinkronisasi node ESP32', false],
        ],
      });
      say(`Aset baru ${qr} (${name}) ditambahkan.`);
    }
    $('#asset-dialog').close();
    renderAll();
  });

  $('#btn-export-assets').addEventListener('click', () => {
    const rows = [
      ['Kode QR', 'Nama Aset', 'Kategori', 'Lokasi', 'Node ESP32', 'Status', 'Telemetri', 'Catatan'],
      ...store.assets.map((a) => [a.qr, a.name, a.category, a.location, a.nodeId, (LEVEL_BADGE[a.status] || LEVEL_BADGE.ok).label, a.metricSummary, a.notes]),
    ];
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadTextFile('teras-daftar-aset.csv', csv, 'text/csv;charset=utf-8');
    say('Ekspor daftar aset CSV selesai.');
  });

  /* ---------- Full Tickets & Backwash Schedules CRUD (#tiket) ---------- */
  const syncSelectsWithAssets = () => {
    const assetOpts = store.assets.map((a) => `<option value="${esc(a.id)}">${esc(a.qr)} · ${esc(a.name)}</option>`).join('');
    ['#tech-asset-select', '#tf-asset', '#bf-asset'].forEach((selId) => {
      const s = $(selId);
      if (!s) return;
      const prev = s.value;
      s.innerHTML = assetOpts;
      if (store.assets.some((a) => a.id === prev)) s.value = prev;
    });

    const techOpts = `<option value="">Belum ditugaskan</option>${DATA.TECHNICIANS.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}`;
    $('#tf-tech').innerHTML = techOpts;
    $('#bf-assignee').innerHTML = DATA.TECHNICIANS.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  };

  const renderTicketsView = () => {
    const q = $('#tix-search').value.trim().toLowerCase();
    const stFilter = $('#tix-stage-filter').value;
    const filtered = sortTickets(store.tickets).filter((t) => {
      if (tixPrioFilter !== 'all' && (t.stage >= 4 || t.level !== tixPrioFilter)) return false;
      if (stFilter === 'open' && t.stage >= 4) return false;
      if (stFilter === 'verify' && t.stage !== 3) return false;
      if (stFilter === 'done' && t.stage < 4) return false;
      if (q) {
        const hay = `${t.id} ${t.qr} ${t.assetName} ${t.title} ${t.tech} ${t.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const container = $('#full-ticket-list');
    if (!filtered.length) {
      container.innerHTML = `<div class="card empty-block"><p>Tidak ada tiket kerja yang cocok dengan filter saat ini.</p></div>`;
      return;
    }
    container.innerHTML = `<ul class="crud-cards">${filtered.map((t) => renderTicketCard(t, true)).join('')}</ul>`;
  };

  const renderSchedulesView = () => {
    const filtered = store.schedules.filter((s) => scheduleStatusFilter === 'all' || s.status === scheduleStatusFilter);
    const wrap = $('#schedule-list');
    if (!filtered.length) {
      wrap.innerHTML = `<div class="empty-block"><p>Belum ada jadwal backwash atau perawatan preventif pada filter ini.</p></div>`;
      return;
    }
    wrap.innerHTML = `
      <table class="resp-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Pekerjaan Backwash / Preventif</th>
            <th>Unit Terkait</th>
            <th>Siklus &amp; Jadwal</th>
            <th>Petugas</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((s) => {
              const cls = s.status === 'Selesai' ? 'b-ok' : s.status === 'Jatuh Tempo' ? 'b-crit' : 'b-warn';
              const dot = s.status === 'Selesai' ? 'dot-ok' : s.status === 'Jatuh Tempo' ? 'dot-crit' : 'dot-warn';
              return `
              <tr>
                <td data-label="ID"><span class="qr-code-tag">${esc(s.id)}</span></td>
                <td data-label="Pekerjaan"><strong>${esc(s.title)}</strong><span class="cell-sub">${esc(s.notes)}</span></td>
                <td data-label="Unit">${esc(s.assetName)}<span class="cell-sub">${esc(s.qr)}</span></td>
                <td data-label="Siklus">${esc(s.interval)}<span class="cell-sub">Target: ${esc(s.nextDate)}</span></td>
                <td data-label="Petugas">${esc(s.assignee)}</td>
                <td data-label="Status"><span class="badge ${cls}"><span class="dot ${dot}" aria-hidden="true"></span>${esc(s.status)}</span></td>
                <td data-label="Aksi">
                  <div class="row-actions">
                    <button type="button" class="btn btn-primary btn-sm" data-sch-act="toggle" data-sid="${esc(s.id)}">${s.status === 'Selesai' ? 'Jadwalkan Lagi' : 'Tandai Selesai'}</button>
                    <button type="button" class="btn btn-ghost btn-sm" data-sch-act="ticket" data-sid="${esc(s.id)}">Buat Tiket</button>
                    <button type="button" class="btn btn-ghost btn-sm" data-sch-act="edit" data-sid="${esc(s.id)}">Edit</button>
                    <button type="button" class="btn btn-ghost btn-sm btn-del" data-sch-act="del" data-sid="${esc(s.id)}">Hapus</button>
                  </div>
                </td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`;
  };

  const setTixTab = (tabName) => {
    activeTixTab = tabName === 'schedules' ? 'schedules' : 'tickets';
    const isTix = activeTixTab === 'tickets';
    $('#tab-btn-tickets').setAttribute('aria-selected', String(isTix));
    $('#tab-btn-tickets').tabIndex = isTix ? 0 : -1;
    $('#tab-btn-schedules').setAttribute('aria-selected', String(!isTix));
    $('#tab-btn-schedules').tabIndex = !isTix ? 0 : -1;
    $('#panel-tickets').hidden = !isTix;
    $('#panel-schedules').hidden = isTix;
  };

  $$('[data-tix-tab]').forEach((tab) => {
    tab.addEventListener('click', () => setTixTab(tab.dataset.tixTab));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = activeTixTab === 'tickets' ? 'schedules' : 'tickets';
        setTixTab(next);
        $(`#tab-btn-${next}`).focus();
      }
    });
  });

  const openTicketModal = (ticketId = null) => {
    syncSelectsWithAssets();
    const t = ticketId ? store.tickets.find((x) => x.id === ticketId) : null;
    $('#tix-dlg-title').textContent = t ? `Edit Tiket ${t.id}` : 'Buat Tiket Kerja Baru';
    $('#tf-id').value = t ? t.id : '';
    if (t) {
      const a = store.assets.find((x) => x.id === t.assetKey || x.qr === t.qr);
      if (a) $('#tf-asset').value = a.id;
    }
    $('#tf-title').value = t ? t.title : '';
    $('#tf-level').value = t ? t.level : 'warn';
    $('#tf-tech').value = t ? t.tech : 'Galih A.';
    $('#tf-stage').value = t ? String(t.stage) : '1';
    $('#tf-notes').value = t ? t.notes : '';
    $('#ticket-dialog').showModal();
  };

  $('#dash-new-ticket').addEventListener('click', () => openTicketModal(null));
  $('#btn-add-ticket').addEventListener('click', () => openTicketModal(null));
  $('#tix-search').addEventListener('input', renderTicketsView);
  $('#tix-stage-filter').addEventListener('change', renderTicketsView);
  $$('[data-tpfilter]').forEach((b) => {
    b.addEventListener('click', () => {
      tixPrioFilter = b.dataset.tpfilter;
      $$('[data-tpfilter]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
      renderTicketsView();
    });
  });

  $('#ticket-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('#tf-id').value.trim();
    const assetId = $('#tf-asset').value;
    const asset = store.assets.find((a) => a.id === assetId) || store.assets[0];
    const title = $('#tf-title').value.trim();
    const level = $('#tf-level').value;
    const tech = $('#tf-tech').value;
    const stage = parseInt($('#tf-stage').value, 10);
    const notes = $('#tf-notes').value.trim();

    const statusMap = {
      0: 'Menunggu Penugasan',
      1: 'Menunggu Inspeksi Lapangan',
      3: 'Bukti Foto Diunggah (Perlu Verifikasi)',
      4: 'Terverifikasi & Ditutup ' + clock(),
    };

    if (id) {
      const existing = store.tickets.find((t) => t.id === id);
      if (existing) {
        Object.assign(existing, {
          assetKey: asset.id,
          qr: asset.qr,
          assetName: asset.name,
          title,
          level,
          tech,
          stage,
          statusText: statusMap[stage] || 'Diproses',
          notes,
          photoUrl: stage >= 3 && !existing.photoUrl ? 'assets/foto-bearing-pompa.jpg' : existing.photoUrl,
          photoTime: stage >= 3 && !existing.photoTime ? clock() : existing.photoTime,
        });
      }
      say(`Tiket ${id} diperbarui.`);
    } else {
      const newId = `TKT-2612-${String(Math.floor(100 + Math.random() * 899))}`;
      store.tickets.unshift({
        id: newId,
        assetKey: asset.id,
        qr: asset.qr,
        assetName: asset.name,
        title,
        level,
        stage: !tech && stage === 1 ? 0 : stage,
        tech,
        detectedAt: clock(),
        statusText: statusMap[!tech && stage === 1 ? 0 : stage] || 'Menunggu Inspeksi Lapangan',
        notes,
        photoUrl: stage >= 3 ? 'assets/foto-bearing-pompa.jpg' : '',
        photoTime: stage >= 3 ? clock() : '',
        closedAt: '',
      });
      say(`Tiket baru ${newId} berhasil dibuat.`);
    }
    $('#ticket-dialog').close();
    renderAll();
  });

  const openBackwashModal = (scheduleId = null) => {
    syncSelectsWithAssets();
    const s = scheduleId ? store.schedules.find((x) => x.id === scheduleId) : null;
    $('#bw-dlg-title').textContent = s ? `Edit Jadwal ${s.id}` : 'Tambah Jadwal Backwash / Preventif';
    $('#bf-id').value = s ? s.id : '';
    $('#bf-title').value = s ? s.title : '';
    if (s) {
      const a = store.assets.find((x) => x.qr === s.qr);
      if (a) $('#bf-asset').value = a.id;
    }
    $('#bf-interval').value = s ? s.interval : 'Setiap 3 Hari';
    $('#bf-date').value = s ? s.nextDate : '05 Des 2026';
    $('#bf-assignee').value = s ? s.assignee : DATA.TECHNICIANS[0];
    $('#bf-status').value = s ? s.status : 'Terjadwal';
    $('#bf-notes').value = s ? s.notes : '';
    $('#backwash-dialog').showModal();
  };

  $('#btn-add-schedule').addEventListener('click', () => openBackwashModal(null));
  $$('[data-sfilter]').forEach((b) => {
    b.addEventListener('click', () => {
      scheduleStatusFilter = b.dataset.sfilter;
      $$('[data-sfilter]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
      renderSchedulesView();
    });
  });

  $('#schedule-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sch-act]');
    if (!btn) return;
    const sid = btn.dataset.sid;
    const act = btn.dataset.schAct;
    const sch = store.schedules.find((x) => x.id === sid);
    if (!sch) return;

    if (act === 'toggle') {
      sch.status = sch.status === 'Selesai' ? 'Terjadwal' : 'Selesai';
      renderAll();
      say(`Jadwal ${sch.title} ditandai ${sch.status}.`);
    } else if (act === 'ticket') {
      const asset = store.assets.find((a) => a.qr === sch.qr) || store.assets[0];
      const newId = `TKT-BW-${String(Math.floor(100 + Math.random() * 899))}`;
      store.tickets.unshift({
        id: newId,
        assetKey: asset.id,
        qr: asset.qr,
        assetName: sch.assetName,
        title: `Eksekusi ${sch.title}`,
        level: 'warn',
        stage: 1,
        tech: sch.assignee,
        detectedAt: clock(),
        statusText: 'Menunggu Inspeksi Lapangan',
        notes: sch.notes || `Dari jadwal preventif ${sch.id}`,
        photoUrl: '',
        photoTime: '',
        closedAt: '',
      });
      setTixTab('tickets');
      renderAll();
      say(`Tiket ${newId} dibuat dari jadwal ${sch.id}.`);
    } else if (act === 'edit') {
      openBackwashModal(sid);
    } else if (act === 'del') {
      openConfirm({
        title: `Hapus Jadwal ${sch.id}?`,
        message: `Jadwal "${sch.title}" (${sch.nextDate}) akan dihapus dari daftar perawatan preventif.`,
        confirmLabel: 'Hapus Jadwal',
        danger: true,
        onConfirm: () => {
          store.schedules = store.schedules.filter((x) => x.id !== sid);
          renderAll();
          say(`Jadwal ${sch.id} dihapus.`);
        },
      });
    }
  });

  $('#backwash-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('#bf-id').value.trim();
    const asset = store.assets.find((a) => a.id === $('#bf-asset').value) || store.assets[0];
    const payload = {
      title: $('#bf-title').value.trim(),
      qr: asset.qr,
      assetName: asset.name,
      interval: $('#bf-interval').value,
      nextDate: $('#bf-date').value.trim(),
      assignee: $('#bf-assignee').value,
      status: $('#bf-status').value,
      notes: $('#bf-notes').value.trim(),
    };
    if (id) {
      const existing = store.schedules.find((s) => s.id === id);
      if (existing) Object.assign(existing, payload);
      say(`Jadwal ${id} diperbarui.`);
    } else {
      const newId = `SCH-${String(store.schedules.length + 1).padStart(3, '0')}`;
      store.schedules.unshift({ id: newId, ...payload });
      setTixTab('schedules');
      say(`Jadwal baru ${newId} ditambahkan.`);
    }
    $('#backwash-dialog').close();
    renderAll();
  });

  /* ---------- Technician Companion & QR Checklists (#teknisi) ---------- */
  const checklistEl = $('#checklist');
  const sendBtn = $('#send-report');
  const sendNote = $('#send-note');
  const phPhotoImg = $('#ph-photo-img');

  const syncChecklist = () => {
    const boxes = $$('#checklist input');
    const checked = boxes.filter((b) => b.checked).length;
    $('#cl-count').textContent = checked + '/4';
    $('#nav-cl-pill').textContent = checked + '/4';
    $('#cl-bar-fill').style.width = (checked / 4) * 100 + '%';
    sendBtn.disabled = checked < 4;
    if (checked < 4) {
      sendNote.hidden = false;
      sendNote.className = 'send-note err';
      sendNote.textContent = 'Lengkapi ' + (4 - checked) + ' butir checklist untuk mengirim laporan.';
      sendNote.dataset.sent = '';
    } else if (sendNote.dataset.sent !== '1') {
      sendNote.hidden = true;
    }
  };

  const loadTechAsset = (assetId) => {
    const a = store.assets.find((x) => x.id === assetId) || store.assets[0];
    if (!a) return;
    currentAssetKey = a.id;
    $('#tech-asset-select').value = a.id;
    $('#qr-scan-input').value = a.qr;
    $('#ph-qr-wrap').innerHTML = DATA.renderQrSvg(a.qr);
    $('#ph-asset-id').textContent = a.qr;
    $('#ph-asset-name').textContent = a.name;
    $('#ph-asset-loc').textContent = a.location;

    const alertEl = $('#ph-alert');
    const dotEl = $('#ph-alert-dot');
    const badgeInfo = LEVEL_BADGE[a.status] || LEVEL_BADGE.ok;
    alertEl.className = a.status === 'crit' ? 'tech-alert crit' : a.status === 'ok' ? 'tech-alert ok' : 'tech-alert';
    dotEl.className = 'dot ' + badgeInfo.dot;
    $('#ph-alert-text').textContent = `${badgeInfo.label}: ${a.metricSummary}`;

    const photo = techDraftPhotos[a.id];
    phPhotoImg.src = photo ? photo.url : 'assets/foto-bearing-pompa.jpg';
    $('#ph-photo-cap').textContent = photo ? photo.cap : a.id === 'pmp1' ? 'Foto bukti terunggah · 21:48' : 'Foto bukti siap dilampirkan';

    const items = $$('#checklist li');
    (a.checks || []).forEach(([label, done], idx) => {
      if (!items[idx]) return;
      items[idx].querySelector('input').checked = Boolean(done);
      items[idx].querySelector('.cl-text').textContent = label;
    });

    const openTix = store.tickets.find((t) => t.qr === a.qr && t.stage < 4);
    $('#ph-notes').value = openTix ? openTix.notes : '';
    sendNote.dataset.sent = '';
    syncChecklist();
    renderTechWorkspace();
  };

  const renderTechWorkspace = () => {
    const open = sortTickets(store.tickets.filter((t) => t.stage < 4));
    $('#tech-open-count').textContent = String(open.length);
    const listEl = $('#tech-task-list');
    if (!open.length) {
      listEl.innerHTML = `<li class="empty-block"><p>Semua tiket kerja aktif telah selesai diverifikasi.</p></li>`;
      return;
    }
    listEl.innerHTML = open
      .map((t) => {
        const b = LEVEL_BADGE[t.level] || LEVEL_BADGE.warn;
        const active = store.assets.find((a) => a.id === currentAssetKey)?.qr === t.qr;
        return `
        <li>
          <button type="button" class="tech-task-btn" data-tech-pick="${esc(t.qr)}" aria-current="${String(active)}">
            <div class="tt-main">
              <strong>${esc(t.id)} · ${esc(t.assetName)}</strong>
              <small>${esc(t.title)} · ${esc(t.statusText)}</small>
            </div>
            <span class="badge ${b.cls}"><span class="dot ${b.dot}" aria-hidden="true"></span>${b.label}</span>
          </button>
        </li>`;
      })
      .join('');
  };

  $('#tech-task-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tech-pick]');
    if (!btn) return;
    const asset = store.assets.find((a) => a.qr === btn.dataset.techPick);
    if (asset) loadTechAsset(asset.id);
  });

  $('#qr-scan-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = $('#qr-scan-input').value.trim().toUpperCase();
    const match = store.assets.find((a) => a.qr.toUpperCase() === raw || a.qr.toUpperCase().endsWith(raw));
    if (!match) {
      say(`Kode QR "${raw}" tidak ditemukan. Coba ASSET-PMP-002 atau ASSET-BLW-001.`);
      return;
    }
    loadTechAsset(match.id);
    say(`QR ${match.qr} terbaca: ${match.name}.`);
  });

  $('#tech-asset-select').addEventListener('change', (e) => loadTechAsset(e.target.value));
  checklistEl.addEventListener('change', syncChecklist);

  $('#ph-photo-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || 'assets/foto-bearing-pompa.jpg');
      techDraftPhotos[currentAssetKey] = { url, cap: `Foto perangkat (${file.name.slice(0, 18)}) · ${clock()}` };
      phPhotoImg.src = url;
      $('#ph-photo-cap').textContent = techDraftPhotos[currentAssetKey].cap;
      say('Foto bukti lapangan berhasil dilampirkan.');
    };
    reader.readAsDataURL(file);
  });

  $('#ph-photo-sample').addEventListener('click', () => {
    techDraftPhotos[currentAssetKey] = { url: 'assets/foto-bearing-pompa.jpg', cap: `Foto contoh bearing · ${clock()}` };
    phPhotoImg.src = 'assets/foto-bearing-pompa.jpg';
    $('#ph-photo-cap').textContent = techDraftPhotos[currentAssetKey].cap;
    say('Foto contoh inspeksi terpasang.');
  });

  sendBtn.addEventListener('click', () => {
    const asset = store.assets.find((a) => a.id === currentAssetKey) || store.assets[0];
    if (!asset) return;
    const boxes = $$('#checklist li');
    asset.checks = boxes.map((li) => [li.querySelector('.cl-text').textContent, li.querySelector('input').checked]);

    const photo = (techDraftPhotos[asset.id] && techDraftPhotos[asset.id].url) || 'assets/foto-bearing-pompa.jpg';
    const notesText = $('#ph-notes').value.trim();
    const nowTime = clock();
    let targetTicket = store.tickets.find((t) => t.qr === asset.qr && t.stage < 4);

    if (targetTicket) {
      targetTicket.stage = 3;
      targetTicket.statusText = 'Bukti Foto Diunggah (Perlu Verifikasi)';
      targetTicket.photoUrl = photo;
      targetTicket.photoTime = nowTime;
      if (!targetTicket.tech) targetTicket.tech = authUser ? authUser.name : 'Galih A.';
      if (notesText) targetTicket.notes = notesText;
    } else {
      const newId = `TKT-QR-${String(Math.floor(100 + Math.random() * 899))}`;
      store.tickets.unshift({
        id: newId,
        assetKey: asset.id,
        qr: asset.qr,
        assetName: asset.name,
        title: `Laporan Inspeksi QR (${asset.category})`,
        level: asset.status === 'crit' ? 'crit' : 'warn',
        stage: 3,
        tech: authUser ? authUser.name : 'Galih A.',
        detectedAt: nowTime,
        statusText: 'Bukti Foto Diunggah (Perlu Verifikasi)',
        notes: notesText || 'Checklist inspeksi digital 4/4 selesai beserta foto lapangan.',
        photoUrl: photo,
        photoTime: nowTime,
        closedAt: '',
      });
    }

    sendNote.className = 'send-note';
    sendNote.dataset.sent = '1';
    sendNote.textContent = `Laporan terkirim ${nowTime}. Menunggu verifikasi pengelola.`;
    sendNote.hidden = false;
    sendBtn.textContent = 'Laporan Terkirim';
    sendBtn.disabled = true;

    renderAll();
    if (view === 'teknisi' && !isStandaloneTech) {
      say('Laporan lapangan & foto dikirim ke Antrean Verifikasi.', 'Buka Dashboard', () => setView('dashboard'));
    }
    setTimeout(() => {
      sendBtn.textContent = 'Kirim Laporan & Bukti Foto';
      syncChecklist();
    }, 2000);
  });

  /* ---------- Compliance 2025 & Reuse Calculator (#kepatuhan) ---------- */
  const renderComplianceView = () => {
    const sorted = [...store.labLogs].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const latest = sorted[0];
    const banner = $('#lab-overall-banner');
    const kpiGrid = $('#lab-kpi-grid');

    if (latest) {
      const ev = DATA.evaluateLabCompliance(latest);
      banner.className = ev.compliant ? 'card compliance-banner' : 'card compliance-banner fail';
      $('#lab-banner-badge').className = 'badge ' + (ev.compliant ? 'b-ok' : 'b-crit');
      $('#lab-banner-badge').innerHTML = `<span class="dot ${ev.compliant ? 'dot-ok' : 'dot-crit'}" aria-hidden="true"></span>${ev.compliant ? 'Memenuhi Baku Mutu Reuse 2025' : 'Melebihi Baku Mutu Reuse'}`;
      $('#lab-banner-meta').textContent = `Sampel Terakhir: ${latest.dateLabel} · ${latest.point}`;
      $('#lab-banner-title').textContent = ev.compliant ? 'Air Olahan Layak Distribusi Taman & Carwash' : 'Perlu Tindakan Korektif Sebelum Water Reuse';
      $('#lab-banner-desc').textContent = ev.compliant
        ? 'Keenam parameter wajib Permen LH/BPLH No. 11 Tahun 2025 berada di dalam ambang aman.'
        : `Parameter melebihi batas: ${ev.failedKeys.map((k) => DATA.PERMEN_2025_LIMITS[k].label).join(', ')}. Jadwalkan backwash filter atau periksa aerasi STP.`;

      kpiGrid.innerHTML = Object.entries(DATA.PERMEN_2025_LIMITS)
        .map(([key, lim]) => {
          const st = ev.statuses[key] || 'ok';
          const b = LEVEL_BADGE[st];
          const valStr = key === 'fecal' ? fmtInt(latest[key]) : key === 'chlorine' ? fmt(latest[key], 2) : fmt(latest[key], 1);
          return `
          <article class="card lab-kpi ${st === 'crit' ? 'is-crit' : st === 'warn' ? 'is-warn' : ''}">
            <span class="lk-label">${esc(lim.label)}</span>
            <strong class="lk-val">${esc(valStr)} <small>${esc(lim.unit)}</small></strong>
            <span class="lk-rule">Batas: ${esc(lim.rule)}</span>
            <span class="badge ${b.cls}"><span class="dot ${b.dot}" aria-hidden="true"></span>${st === 'crit' ? 'Melebihi' : st === 'warn' ? 'Mendekati' : 'Aman'}</span>
          </article>`;
        })
        .join('');
    } else {
      kpiGrid.innerHTML = '';
    }

    const q = $('#lab-search').value.trim().toLowerCase();
    const filtered = sorted.filter((log) => {
      const ev = DATA.evaluateLabCompliance(log);
      if (labStatusFilter === 'pass' && !ev.compliant) return false;
      if (labStatusFilter === 'fail' && ev.compliant) return false;
      if (q) {
        const hay = `${log.id} ${log.dateLabel} ${log.point} ${log.labName} ${log.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const labWrap = $('#lab-list');
    if (!filtered.length) {
      labWrap.innerHTML = `<div class="empty-block"><p>Belum ada catatan uji laboratorium yang sesuai filter saat ini.</p></div>`;
    } else {
      labWrap.innerHTML = `
        <table class="resp-table">
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Titik Sampling</th>
              <th>pH / BOD / COD</th>
              <th>TSS / Fecal / Klorin</th>
              <th>Kepatuhan</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map((log) => {
                const ev = DATA.evaluateLabCompliance(log);
                return `
                <tr>
                  <td data-label="Tanggal"><strong>${esc(log.dateLabel)}</strong><span class="cell-sub">${esc(log.id)}</span></td>
                  <td data-label="Titik Sampling">${esc(log.point)}<span class="cell-sub">${esc(log.notes)}</span></td>
                  <td data-label="pH / BOD / COD">pH ${fmt(log.ph, 1)} · BOD ${fmt(log.bod, 1)} · COD ${fmt(log.cod, 0)}</td>
                  <td data-label="TSS / Fecal / Cl">TSS ${fmt(log.tss, 0)} · ${fmtInt(log.fecal)} MPN · Cl ${fmt(log.chlorine, 2)}</td>
                  <td data-label="Status"><span class="badge ${ev.compliant ? 'b-ok' : 'b-crit'}"><span class="dot ${ev.compliant ? 'dot-ok' : 'dot-crit'}" aria-hidden="true"></span>${ev.compliant ? 'Memenuhi' : 'Melebihi Ambang'}</span></td>
                  <td data-label="Aksi">
                    <div class="row-actions">
                      ${!ev.compliant ? `<button type="button" class="btn btn-primary btn-sm" data-lab-act="ticket" data-lid="${esc(log.id)}">Buat Tiket</button>` : ''}
                      <button type="button" class="btn btn-ghost btn-sm" data-lab-act="edit" data-lid="${esc(log.id)}">Edit</button>
                      <button type="button" class="btn btn-ghost btn-sm btn-del" data-lab-act="del" data-lid="${esc(log.id)}">Hapus</button>
                    </div>
                  </td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>`;
    }
    renderReuseCalculator();
  };

  const renderReuseCalculator = () => {
    const r = DATA.computeReuseSavings(store.reuseCalc.residents, store.reuseCalc.reusePct);
    $('#calc-residents').value = r.residents;
    $('#calc-reuse-pct').value = r.reusePct;
    $('#out-calc-res').textContent = `${fmtInt(r.residents)} orang`;
    $('#out-calc-pct').textContent = `${r.reusePct}%`;
    $('#calc-bar-reuse').style.width = `${r.reusePct}%`;
    $('#calc-bar-fresh').style.width = `${r.freshPct}%`;
    $('#calc-pct-reuse-lbl').textContent = `${r.reusePct}%`;
    $('#calc-pct-fresh-lbl').textContent = `${r.freshPct}%`;
    $('#calc-total-daily').textContent = `${fmtInt(r.dailyTotalL)} L/hari`;
    $('#calc-reuse-daily').textContent = `${fmtInt(r.dailyReuseL)} L/hari`;
    $('#calc-reuse-monthly').textContent = `${fmt(r.monthlyM3, 1)} m³/bulan`;
    $('#calc-reuse-yearly').textContent = `${fmt(r.yearlyM3, 1)} m³/tahun`;
  };

  $('#calc-residents').addEventListener('input', (e) => {
    store.reuseCalc.residents = parseInt(e.target.value, 10) || 100;
    renderReuseCalculator();
    renderKpis();
  });
  $('#calc-reuse-pct').addEventListener('input', (e) => {
    store.reuseCalc.reusePct = parseInt(e.target.value, 10) || 20;
    renderReuseCalculator();
    renderKpis();
  });

  const updateLabModalPreview = () => {
    const draft = {
      ph: parseFloat($('#lf-ph').value) || 0,
      bod: parseFloat($('#lf-bod').value) || 0,
      cod: parseFloat($('#lf-cod').value) || 0,
      tss: parseFloat($('#lf-tss').value) || 0,
      fecal: parseFloat($('#lf-fecal').value) || 0,
      chlorine: parseFloat($('#lf-chlorine').value) || 0,
    };
    const ev = DATA.evaluateLabCompliance(draft);
    const box = $('#lf-preview');
    box.className = ev.compliant ? 'lab-live-eval' : 'lab-live-eval fail';
    box.textContent = ev.compliant
      ? 'Evaluasi Otomatis Permen LH/BPLH 11/2025: Memenuhi semua 6 parameter Water Reuse.'
      : `Evaluasi Otomatis: Melebihi ambang pada ${ev.failedKeys.map((k) => DATA.PERMEN_2025_LIMITS[k].label).join(', ')}.`;
  };
  ['#lf-ph', '#lf-bod', '#lf-cod', '#lf-tss', '#lf-fecal', '#lf-chlorine'].forEach((id) => {
    $(id).addEventListener('input', updateLabModalPreview);
  });

  const openLabModal = (logId = null) => {
    const l = logId ? store.labLogs.find((x) => x.id === logId) : null;
    $('#lab-dlg-title').textContent = l ? `Edit Catatan Uji Lab ${l.id}` : 'Tambah Hasil Uji Lab Baku Mutu 2025';
    $('#lf-id').value = l ? l.id : '';
    $('#lf-date').value = l ? l.date : '2026-12-01';
    $('#lf-lab').value = l ? l.labName : 'Lab Lingkungan Terakreditasi KAN';
    $('#lf-point').value = l ? l.point : 'Outlet Treated Water & RO (Reuse Taman & Carwash)';
    $('#lf-ph').value = l ? l.ph : '7.1';
    $('#lf-bod').value = l ? l.bod : '6.8';
    $('#lf-cod').value = l ? l.cod : '26.0';
    $('#lf-tss').value = l ? l.tss : '12.0';
    $('#lf-fecal').value = l ? l.fecal : '42';
    $('#lf-chlorine').value = l ? l.chlorine : '0.45';
    $('#lf-notes').value = l ? l.notes : '';
    updateLabModalPreview();
    $('#lab-dialog').showModal();
  };

  $('#btn-add-lab').addEventListener('click', () => openLabModal(null));
  $('#lab-search').addEventListener('input', renderComplianceView);
  $$('[data-lfilter]').forEach((b) => {
    b.addEventListener('click', () => {
      labStatusFilter = b.dataset.lfilter;
      $$('[data-lfilter]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
      renderComplianceView();
    });
  });

  $('#lab-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lab-act]');
    if (!btn) return;
    const lid = btn.dataset.lid;
    const act = btn.dataset.labAct;
    const log = store.labLogs.find((x) => x.id === lid);
    if (!log) return;

    if (act === 'edit') {
      openLabModal(lid);
    } else if (act === 'ticket') {
      const ev = DATA.evaluateLabCompliance(log);
      const asset = store.assets.find((a) => a.qr === 'ASSET-RO-001') || store.assets[0];
      const newId = `TKT-LAB-${String(Math.floor(100 + Math.random() * 899))}`;
      store.tickets.unshift({
        id: newId,
        assetKey: asset.id,
        qr: asset.qr,
        assetName: asset.name,
        title: `Tindak Lanjut Uji Lab (${ev.failedKeys.map((k) => DATA.PERMEN_2025_LIMITS[k].label).join(', ')})`,
        level: 'crit',
        stage: 1,
        tech: 'Rivaldi G.',
        detectedAt: clock(),
        statusText: 'Menunggu Inspeksi Lapangan',
        notes: `Dari hasil sampling ${log.dateLabel}: ${log.notes || 'Melebihi baku mutu reuse Permen LH/BPLH 11/2025.'}`,
        photoUrl: '',
        photoTime: '',
        closedAt: '',
      });
      renderAll();
      say(`Tiket investigasi ${newId} dibuat di Antrean Tindakan.`, 'Lihat Tiket', () => setView('tiket'));
    } else if (act === 'del') {
      openConfirm({
        title: `Hapus Catatan Lab ${log.id}?`,
        message: `Hasil uji laboratorium tanggal ${log.dateLabel} (${log.point}) akan dihapus dari arsip sesi ini.`,
        confirmLabel: 'Hapus Catatan',
        danger: true,
        onConfirm: () => {
          store.labLogs = store.labLogs.filter((x) => x.id !== lid);
          renderAll();
          say(`Catatan uji lab ${log.id} dihapus.`);
        },
      });
    }
  });

  $('#lab-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('#lf-id').value.trim();
    const dateVal = $('#lf-date').value;
    const payload = {
      date: dateVal,
      dateLabel: dateToIndo(dateVal),
      labName: $('#lf-lab').value.trim(),
      point: $('#lf-point').value.trim(),
      ph: parseFloat($('#lf-ph').value) || 7.0,
      bod: parseFloat($('#lf-bod').value) || 0,
      cod: parseFloat($('#lf-cod').value) || 0,
      tss: parseFloat($('#lf-tss').value) || 0,
      fecal: parseFloat($('#lf-fecal').value) || 0,
      chlorine: parseFloat($('#lf-chlorine').value) || 0,
      notes: $('#lf-notes').value.trim(),
    };
    if (id) {
      const existing = store.labLogs.find((x) => x.id === id);
      if (existing) Object.assign(existing, payload);
      say(`Catatan uji lab ${id} diperbarui.`);
    } else {
      const newId = `LAB-${dateVal.slice(0, 7)}-${String(store.labLogs.length + 1)}`;
      store.labLogs.unshift({ id: newId, ...payload });
      say(`Hasil uji lab ${newId} disimpan ke arsip.`);
    }
    $('#lab-dialog').close();
    renderAll();
  });

  $('#btn-export-lab').addEventListener('click', () => {
    const rows = [
      ['ID Log', 'Tanggal', 'Titik Sampling', 'Laboratorium', 'pH', 'BOD (mg/L)', 'COD (mg/L)', 'TSS (mg/L)', 'Fecal Coliform (MPN/100mL)', 'Sisa Klorin (mg/L)', 'Status Permen LH 11/2025', 'Catatan'],
      ...store.labLogs.map((l) => {
        const ev = DATA.evaluateLabCompliance(l);
        return [l.id, l.dateLabel, l.point, l.labName, l.ph, l.bod, l.cod, l.tss, l.fecal, l.chlorine, ev.compliant ? 'Memenuhi' : 'Melebihi Ambang', l.notes];
      }),
    ];
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadTextFile('teras-arsip-uji-lab-2025.csv', csv, 'text/csv;charset=utf-8');
    say('Ekspor arsip uji lab CSV selesai.');
  });

  /* ---------- Navigation & Cluster State ---------- */
  const mainEl = $('#main');
  const appView = $('#app-view');
  const stView = $('#state-view');
  const simView = $('#sim-view');
  const assetsView = $('#assets-view');
  const ticketsView = $('#tickets-view');
  const complianceView = $('#compliance-view');
  const selCluster = $('#cluster');
  const gw = $('#gateway');
  const gwText = $('#gateway-text');
  const gwDot = $('#gw-dot');

  const setGw = (cls, dot, html) => {
    gw.className = 'gateway ' + cls;
    gwDot.className = 'dot ' + dot;
    gwText.innerHTML = html;
  };
  const clusterNames = {
    harmoni: 'Klaster Griya Harmoni',
    asri: 'Klaster Taman Asri',
    permai: 'Klaster Bukit Permai',
  };
  let retries = 0;
  const backBtn = '<button type="button" class="btn btn-ghost" data-back>Kembali ke Klaster Griya Harmoni</button>';

  const applyView = (comp = null) => {
    const home = selCluster.value === 'harmoni';
    mainEl.dataset.view = view;
    appView.hidden = !(home && (view === 'dashboard' || view === 'teknisi'));
    simView.hidden = !(home && view === 'simulasi');
    assetsView.hidden = !(home && view === 'aset');
    ticketsView.hidden = !(home && view === 'tiket');
    complianceView.hidden = !(home && view === 'kepatuhan');

    $$('[data-nav]').forEach((link) => {
      if (link.dataset.nav === view) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.dispatchEvent(new CustomEvent('teras:view', { detail: { sim: home && view === 'simulasi', comp } }));
  };

  function setView(nextView, comp = null) {
    view = VALID_VIEWS.has(nextView) ? nextView : 'dashboard';
    const targetHash = '#' + view;
    if (!isStandaloneTech && location.hash !== targetHash) {
      history.replaceState(null, '', targetHash);
    }
    if (selCluster.value !== 'harmoni') {
      selCluster.value = 'harmoni';
      renderCluster('harmoni', comp);
    } else {
      applyView(comp);
    }
    window.scrollTo(0, 0);
  }

  $$('[data-nav]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      toast.hidden = true;
      setView(link.dataset.nav);
    });
  });

  $$('[data-jump-view]').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.jumpView));
  });

  window.addEventListener('hashchange', () => {
    view = parseHash();
    applyView();
  });

  $('#jump-tech-btn').addEventListener('click', () => setView('teknisi'));

  const renderCluster = (v, comp = null) => {
    if (v === 'harmoni') {
      stView.hidden = true;
      setGw('', 'dot-ok', 'ESP32 Online<span class="gw-detail"> · Real-Time</span>');
      applyView(comp);
      return;
    }
    [appView, simView, assetsView, ticketsView, complianceView].forEach((el) => (el.hidden = true));
    stView.hidden = false;
    document.dispatchEvent(new CustomEvent('teras:view', { detail: { sim: false } }));
    stView.innerHTML = '<div class="skel" role="status" aria-label="Memuat data klaster"><i></i><i></i><i></i></div>';
    setGw('idle', 'dot-idle', 'Menghubungkan ke ' + clusterNames[v] + '...');
    setTimeout(() => {
      if (selCluster.value !== v) return;
      if (v === 'asri') {
        setGw('idle', 'dot-idle', 'Belum ada node');
        stView.innerHTML =
          '<h2>Belum ada node ESP32 di Klaster Taman Asri</h2><p>Aset STP dan pompa di klaster ini belum terdaftar. Daftarkan unit melalui menu Aset &amp; QR, tempel stiker QR, lalu hubungkan node sensor untuk mulai memantau.</p><div class="state-actions">' +
          backBtn +
          '</div>';
      } else {
        retries++;
        setGw('off', 'dot-crit', 'Gateway Offline');
        stView.innerHTML =
          '<h2>Gateway Klaster Bukit Permai tidak merespons</h2><p>Data terakhir diterima 21:38 WIB. Node menyimpan pembacaan di buffer lokal dan akan menyinkronkannya otomatis saat Wi-Fi pulih. Periksa catu daya panel dan router ruang utilitas.' +
          (retries > 1 ? ' Percobaan ke-' + retries + ' pukul ' + clock() + ' belum berhasil.' : '') +
          '</p><div class="state-actions"><button type="button" class="btn btn-primary" data-retry>Coba Hubungkan Ulang</button>' +
          backBtn +
          '</div>';
      }
    }, 500);
  };

  selCluster.addEventListener('change', () => renderCluster(selCluster.value));
  stView.addEventListener('click', (e) => {
    if (e.target.closest('[data-back]')) {
      selCluster.value = 'harmoni';
      renderCluster('harmoni');
    }
    if (e.target.closest('[data-retry]')) renderCluster('permai');
  });

  function renderAll() {
    syncSelectsWithAssets();
    renderKpis();
    renderChart();
    renderDashboardTickets();
    renderAssetsView();
    renderTicketsView();
    renderSchedulesView();
    renderComplianceView();
    loadTechAsset(currentAssetKey);
  }

  /* ---------- Bootstrap ---------- */
  if (isStandaloneTech) {
    enterApp('teknisi');
  } else {
    fillLoginPreset('pengelola');
  }
})();
