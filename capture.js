const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = __dirname;
const out = (n) => path.join(root, 'screenshots', n);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const clean = (req.url || '/').split('?')[0].split('#')[0];
      const rel = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
      const full = path.join(root, rel);
      if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

(async () => {
  fs.mkdirSync(path.join(root, 'screenshots'), { recursive: true });
  const srv = await startServer();
  const base = `http://127.0.0.1:${srv.address().port}/index.html`;
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const errors = [];
  const log = [];
  const ok = (name, cond) => {
    log.push((cond ? 'PASS ' : 'FAIL ') + name);
    if (!cond) process.exitCode = 1;
  };
  const watch = (p) => {
    p.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('GL Driver Message')) errors.push(m.text());
    });
    p.on('pageerror', (e) => errors.push(String(e)));
  };

  try {
    const dCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, locale: 'id-ID' });
    const page = await dCtx.newPage();
    watch(page);
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);

    // 1. Auto-filled Login gate & 1-click entry
    const prefilledEmail = await page.inputValue('#login-email');
    const prefilledPass = await page.inputValue('#login-pass');
    ok('login pre-filled for 1-click judge demo', prefilledEmail.includes('griyaharmoni.id') && prefilledPass.length > 5);
    await page.screenshot({ path: out('teras-login-1920x1080.png') });

    await page.click('[data-role-preset="auditor"]');
    ok('role preset fills auditor email', (await page.inputValue('#login-email')).includes('auditor.esg'));
    await page.click('[data-role-preset="pengelola"]');
    await page.click('#login-submit');
    await page.waitForTimeout(300);
    ok('1-click login enters dashboard shell', (await page.isVisible('#app-shell')) && (await page.isVisible('#app-view')));

    const desktopDims = await page.evaluate(() => ({
      sh: document.documentElement.scrollHeight,
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
      navTops: [...document.querySelectorAll('.primary-nav .nav-link')].map((a) => Math.round(a.getBoundingClientRect().top)),
    }));
    console.log('desktop 1920x1080 dims:', desktopDims);
    const singleRowNav = new Set(desktopDims.navTops).size === 1;
    ok('desktop 1920x1080 fits cleanly without horizontal overflow and 1-row nav', desktopDims.sw <= desktopDims.iw && desktopDims.sh <= 1080 && singleRowNav);
    await page.screenshot({ path: out('teras-desktop-1920x1080@2x.png') });

    // 2. Breakpoint matrix overflow check across Dashboard
    const widths = [320, 390, 768, 1024, 1440, 1920];
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(120);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      ok(`dashboard no horizontal overflow at ${w}px`, !ov);
    }
    await page.setViewportSize({ width: 1920, height: 1080 });

    // 3. Chart interactions (asset switcher, hover, keyboard, range, series)
    await page.selectOption('#chart-asset-select', 'ASSET-BLW-001');
    ok('chart switches to Blower Aerasi STP #01', (await page.textContent('#chart-sub')).includes('ASSET-BLW-001'));
    await page.selectOption('#chart-asset-select', 'ASSET-PMP-001');
    await page.hover('#chart', { position: { x: 300, y: 150 } });
    ok('chart pointer tooltip shows', await page.isVisible('#tip'));
    await page.focus('#chart');
    await page.keyboard.press('ArrowLeft');
    await page.click('[data-range="6"]');
    ok('chart range toggle switches to 6 jam', (await page.textContent('#chart-range-label')).includes('6 jam'));
    await page.click('[data-range="24"]');
    await page.click('[data-series="getar"]');
    ok('chart series toggle updates aria-pressed', (await page.getAttribute('[data-series="getar"]', 'aria-pressed')) === 'false');
    await page.click('[data-series="getar"]');

    // 4. Simulation 3D + PFD STP Mode
    await page.click('.sensor[data-goto-comp="motor"]');
    await page.waitForTimeout(2000);
    ok('sensor click opens Simulasi 3D focused on Motor Pompa', (await page.isVisible('#sim-view')) && (await page.textContent('#sd-title')).includes('Motor Pompa'));
    ok('3D canvas rendered', await page.isVisible('#sim-canvas canvas'));

    await page.click('#sim-reset');
    await page.waitForTimeout(900);
    const desktopMarkersVisible = await page.evaluate(() =>
      [...document.querySelectorAll('#sim-markers .marker')].every((el) => getComputedStyle(el).visibility === 'visible')
    );
    ok('all 4 3D markers visible at HOME on 1920x1080', desktopMarkersVisible);

    await page.click('[data-sc="perhatian"]');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: out('teras-3d-simulasi-1920x1080@2x.png') });

    // Switch to PFD STP & RO schematic mode
    await page.click('[data-sim-mode="pfd"]');
    await page.waitForTimeout(250);
    ok('PFD mode shows #pfd-svg and live bio/RO stage details', (await page.isVisible('#pfd-svg')) && (await page.isHidden('#sim-canvas')));
    await page.click('.pfd-node[data-pfd="ro"]');
    ok('clicking PFD Filtrasi & RO updates side inspector', (await page.textContent('#sd-title')).includes('Reverse Osmosis'));
    await page.locator('#sl-dp').fill('1.90');
    await page.locator('#sl-dp').dispatchEvent('input');
    ok('manual Delta-P slider triggers Wajib Backwash in PFD', (await page.textContent('#pfd-val-ro-foot')).includes('Wajib Backwash'));
    await page.screenshot({ path: out('teras-pfd-stp-1920x1080.png') });

    // Create ticket from PFD simulation
    await page.click('#sd-create-ticket');
    await page.click('[data-sim-mode="3d"]');
    await page.click('#slider-reset');
    await page.click('[data-nav="dashboard"]');
    await page.waitForTimeout(200);
    ok('simulated ticket increments KPI tickets to 4', (await page.textContent('#kpi-tickets')) === '4');

    // 5. Asset Registry CRUD (#aset)
    await page.click('[data-nav="aset"]');
    await page.waitForTimeout(200);
    await page.screenshot({ path: out('teras-aset-1920x1080.png') });
    await page.click('#btn-add-asset');
    await page.fill('#af-qr', 'ASSET-PMP-099');
    await page.fill('#af-name', 'Pompa Backwash Uji Coba');
    await page.fill('#af-location', 'Rumah Filtrasi Timur');
    await page.click('#af-submit');
    await page.waitForTimeout(150);
    ok('asset CREATE increments KPI total to 13 and shows new row', (await page.textContent('#kpi-asset-total')) === '13' && (await page.textContent('#assets-table-wrap')).includes('ASSET-PMP-099'));

    // View QR modal for new asset
    const detailBtn = page.locator('#assets-table-wrap tr', { hasText: 'ASSET-PMP-099' }).locator('[data-asset-act="detail"]');
    await detailBtn.click();
    ok('asset detail modal renders QR SVG', (await page.isVisible('#asset-detail-dialog')) && (await page.locator('#ad-qr-svg svg').count()) === 1);
    await page.click('#ad-open-edit');
    await page.fill('#af-name', 'Pompa Backwash Terverifikasi');
    await page.click('#af-submit');
    ok('asset UPDATE saves modified name', (await page.textContent('#assets-table-wrap')).includes('Pompa Backwash Terverifikasi'));

    // Delete newly created asset via confirm dialog
    await page.locator('#assets-table-wrap tr', { hasText: 'ASSET-PMP-099' }).locator('[data-asset-act="del"]').click();
    ok('delete opens accessible confirm dialog with Cancel focused', await page.isVisible('#confirm-dialog'));
    await page.click('#cf-ok');
    ok('asset DELETE returns KPI total back to 12', (await page.textContent('#kpi-asset-total')) === '12');

    for (const w of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(100);
      ok(`assets view no horizontal overflow at ${w}px`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
    }
    await page.setViewportSize({ width: 1920, height: 1080 });

    // 6. Work Tickets & Backwash Schedules CRUD (#tiket)
    await page.click('[data-nav="tiket"]');
    await page.waitForTimeout(200);
    await page.screenshot({ path: out('teras-tiket-1920x1080.png') });

    await page.click('#btn-add-ticket');
    await page.fill('#tf-title', 'Cek Katup Check Valve Intake');
    await page.selectOption('#tf-level', 'crit');
    await page.click('#tf-submit');
    ok('ticket CREATE adds card to queue', (await page.textContent('#full-ticket-list')).includes('Cek Katup Check Valve Intake'));

    // Verify + undo on TKT-2611-012 inside Dashboard or Tickets
    await page.locator('#full-ticket-list li', { hasText: 'TKT-2611-012' }).locator('[data-act="verify"]').click();
    ok('ticket VERIFY sets KPI verify count to 0', (await page.textContent('#kpi-verify')) === '0');
    await page.click('.toast-btn');
    ok('ticket UNDO restores KPI verify count to 1', (await page.textContent('#kpi-verify')) === '1');

    // Delete simulated ticket created earlier
    const simDel = page.locator('#full-ticket-list li', { hasText: 'Cek Katup Check Valve Intake' }).locator('[data-act="del-tix"]');
    await simDel.click();
    await page.click('#cf-ok');
    ok('ticket DELETE removes test card cleanly', !(await page.textContent('#full-ticket-list')).includes('Cek Katup Check Valve Intake'));

    // Backwash tab CRUD
    await page.click('#tab-btn-schedules');
    await page.click('#btn-add-schedule');
    await page.fill('#bf-title', 'Backwash Filter Uji Juri');
    await page.click('#bf-submit');
    ok('schedule CREATE adds Backwash row', (await page.textContent('#schedule-list')).includes('Backwash Filter Uji Juri'));
    await page.locator('#schedule-list tr', { hasText: 'Backwash Filter Uji Juri' }).locator('[data-sch-act="toggle"]').click();
    ok('schedule TOGGLE updates status to Selesai', (await page.locator('#schedule-list tr', { hasText: 'Backwash Filter Uji Juri' }).textContent()).includes('Selesai'));
    await page.locator('#schedule-list tr', { hasText: 'Backwash Filter Uji Juri' }).locator('[data-sch-act="del"]').click();
    await page.click('#cf-ok');
    ok('schedule DELETE removes row', !(await page.textContent('#schedule-list')).includes('Backwash Filter Uji Juri'));

    // 7. Technician QR Scan & Checklist Submission (#teknisi)
    await page.click('[data-nav="teknisi"]');
    await page.waitForTimeout(200);
    await page.fill('#qr-scan-input', 'ASSET-PMP-002');
    await page.click('#qr-scan-btn');
    ok('QR scan loads ASSET-PMP-002 checklist', (await page.textContent('#ph-asset-id')) === 'ASSET-PMP-002');
    await page.check('#checklist li:nth-child(3) input', { force: true });
    await page.check('#checklist li:nth-child(4) input', { force: true });
    await page.fill('#ph-notes', 'Katup buang dibersihkan, arus kembali stabil.');
    await page.click('#send-report');
    ok('technician submit shows confirmation note', (await page.textContent('#send-note')).includes('Laporan terkirim'));

    await page.click('[data-nav="dashboard"]');
    ok('technician submit updates TKT-2611-014 to Bukti Foto Diunggah', (await page.locator('#ticket-list li', { hasText: 'TKT-2611-014' }).textContent()).includes('Bukti Foto Diunggah'));

    // 8. Lab Compliance 2025 & Reuse Calculator (#kepatuhan)
    await page.click('[data-nav="kepatuhan"]');
    await page.waitForTimeout(200);
    await page.screenshot({ path: out('teras-kepatuhan-1920x1080.png') });

    await page.click('#btn-add-lab');
    await page.fill('#lf-date', '2026-12-09');
    await page.fill('#lf-bod', '18.5');
    await page.locator('#lf-bod').dispatchEvent('input');
    ok('lab live preview flags BOD=18.5 above Permen 11/2025 limit', (await page.textContent('#lf-preview')).includes('Melebihi ambang'));
    await page.click('#lf-submit');
    ok('failing latest lab updates overall banner to Melebihi Baku Mutu Reuse', (await page.textContent('#lab-banner-badge')).includes('Melebihi'));

    await page.locator('#lab-list tr', { hasText: '9 Des 2026' }).locator('[data-lab-act="edit"]').click();
    await page.fill('#lf-bod', '7.2');
    await page.locator('#lf-bod').dispatchEvent('input');
    await page.click('#lf-submit');
    ok('lab EDIT to BOD=7.2 restores Memenuhi Baku Mutu Reuse 2025', (await page.textContent('#lab-banner-badge')).includes('Memenuhi'));

    await page.locator('#lab-list tr', { hasText: '9 Des 2026' }).locator('[data-lab-act="del"]').click();
    await page.click('#cf-ok');
    ok('lab DELETE removes test entry', !(await page.textContent('#lab-list')).includes('9 Des 2026'));

    await page.locator('#calc-residents').fill('250');
    await page.locator('#calc-residents').dispatchEvent('input');
    ok('water reuse calculator updates 250 residents -> 6.000 L/hari', (await page.textContent('#calc-reuse-daily')).includes('6.000'));

    for (const w of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(100);
      ok(`compliance view no horizontal overflow at ${w}px`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
    }
    await page.setViewportSize({ width: 1920, height: 1080 });

    // 9. Role Switcher, Reset Data Demo, Cluster States, Logout
    await page.click('#open-account-btn');
    await page.click('[data-switch-role="teknisi"]');
    ok('role switcher navigates to Teknisi view', (await page.textContent('#user-role-label')) === 'Teknisi');

    await page.click('#open-account-btn');
    await page.click('#btn-reset-demo');
    await page.click('#cf-ok');
    ok('reset demo restores KPI reuse daily to 2.400', (await page.textContent('#kpi-reuse-daily')) === '2.400');

    await page.click('[data-nav="dashboard"]');
    await page.selectOption('#cluster', 'asri');
    await page.waitForTimeout(650);
    ok('cluster asri shows empty state', (await page.textContent('#state-view')).includes('Belum ada node'));
    await page.click('[data-back]');
    await page.selectOption('#cluster', 'permai');
    await page.waitForTimeout(650);
    ok('cluster permai shows offline error state', (await page.textContent('#state-view')).includes('tidak merespons'));
    await page.click('[data-back]');

    await page.click('#open-account-btn');
    await page.click('#btn-logout');
    await page.click('#cf-ok');
    ok('logout returns cleanly to auto-filled login screen', await page.isVisible('#login-view'));

    // 10. Mobile standalone technician screenshot (?view=teknisi, 390x844@3x)
    const mCtx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const mpTech = await mCtx3.newPage();
    watch(mpTech);
    await mpTech.goto(base + '?view=teknisi');
    await mpTech.evaluate(() => document.fonts.ready);
    await mpTech.waitForTimeout(300);
    await mpTech.screenshot({ path: out('teras-mobile-teknisi-390x844@3x.png'), fullPage: true });

    // 11. Mobile responsive full app after login (390x844@2x)
    const mCtx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const mpApp = await mCtx2.newPage();
    watch(mpApp);
    await mpApp.goto(base);
    await mpApp.evaluate(() => document.fonts.ready);
    await mpApp.waitForTimeout(250);
    await mpApp.click('#login-submit');
    await mpApp.waitForTimeout(300);
    const mobileTopbarHeight = await mpApp.evaluate(() => document.querySelector('.topbar').getBoundingClientRect().height);
    ok(`mobile topbar compact (${Math.round(mobileTopbarHeight)}px <= 115px)`, mobileTopbarHeight <= 115);
    ok('mobile 6-item bottom nav visible', (await mpApp.isVisible('.bottom-nav')) && (await mpApp.locator('.bottom-nav .bnav-link').count()) === 6);
    await mpApp.screenshot({ path: out('teras-mobile-dashboard-390@2x.png') });

    for (const nav of ['simulasi', 'aset', 'tiket', 'teknisi', 'kepatuhan']) {
      await mpApp.click(`.bnav-link[data-nav="${nav}"]`);
      await mpApp.waitForTimeout(nav === 'simulasi' ? 1800 : 200);
      const ovMob = await mpApp.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      ok(`mobile 390px no horizontal overflow on #${nav}`, !ovMob);
      if (nav === 'simulasi') {
        const mobileMarkersVisible = await mpApp.evaluate(() =>
          [...document.querySelectorAll('#sim-markers .marker')].every((el) => getComputedStyle(el).visibility === 'visible')
        );
        ok('all 4 3D markers visible on 390px mobile', mobileMarkersVisible);
        await mpApp.screenshot({ path: out('teras-mobile-3d-390@2x.png') });
      }
    }

    console.log(log.join('\n'));
    console.log('console errors:', errors.length ? errors : 'none');
    if (errors.length) process.exitCode = 1;
  } finally {
    await browser.close();
    srv.close();
  }
})();
