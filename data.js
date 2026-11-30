(() => {
  const DEMO_ACCOUNTS = {
    pengelola: {
      id: 'pengelola',
      name: 'Hella Dwi Pratiwi',
      initials: 'HD',
      roleLabel: 'Pengelola Kawasan',
      shortRole: 'Pengelola',
      email: 'pengelola@griyaharmoni.id',
      pass: 'teras-demo-2026',
      landing: 'dashboard',
      scope: 'Akses penuh monitoring, CRUD aset, tiket, dan uji lab',
    },
    teknisi: {
      id: 'teknisi',
      name: 'Galih Alam Putra',
      initials: 'GA',
      roleLabel: 'Teknisi Lapangan',
      shortRole: 'Teknisi',
      email: 'galih.teknisi@griyaharmoni.id',
      pass: 'teknisi-demo-2026',
      landing: 'teknisi',
      scope: 'Scan QR aset, checklist inspeksi digital, dan unggah foto',
    },
    auditor: {
      id: 'auditor',
      name: 'Auditor ESG BTN',
      initials: 'AE',
      roleLabel: 'Auditor / Juri BTN',
      shortRole: 'Auditor',
      email: 'auditor.esg@btn-demo.id',
      pass: 'audit-demo-2026',
      landing: 'kepatuhan',
      scope: 'Evaluasi kepatuhan Permen LH 11/2025 dan konservasi air',
    },
  };

  const TECHNICIANS = ['Rivaldi G.', 'Galih A.', 'Sofia I.', 'Fariz I.', 'Hella D.'];

  const ASSET_CATEGORIES = [
    'Blower STP',
    'Pompa Booster',
    'Pompa Distribusi',
    'Filter & RO',
    'Tangki & Tandon',
    'Panel MCB',
  ];

  const PERMEN_2025_LIMITS = {
    ph: { label: 'pH', min: 6.0, max: 9.0, unit: 'pH', rule: '6,0 - 9,0' },
    bod: { label: 'BOD', max: 12, unit: 'mg/L', rule: 'maks. 12 mg/L' },
    cod: { label: 'COD', max: 80, unit: 'mg/L', rule: 'maks. 80 mg/L' },
    tss: { label: 'TSS', max: 30, unit: 'mg/L', rule: 'maks. 30 mg/L' },
    fecal: { label: 'Fecal Coliform', max: 200, unit: 'MPN/100 mL', rule: 'maks. 200 MPN/100 mL' },
    chlorine: { label: 'Sisa Klorin', max: 1.0, unit: 'mg/L', rule: 'maks. 1,0 mg/L' },
  };

  function buildPoints(profileKey) {
    const N = 144;
    const END_MIN = 22 * 60;
    let seed = profileKey === 'ASSET-PMP-001' ? 7 : profileKey === 'ASSET-BLW-001' ? 19 : profileKey === 'ASSET-PMP-002' ? 31 : 43;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647 - 0.5;
    };
    const pts = [];
    for (let i = 0; i < N; i++) {
      const minsAgo = (N - 1 - i) * 10;
      const t = (END_MIN - minsAgo + 1440) % 1440;
      const day = Math.sin((t / 1440) * Math.PI * 2 - 1.2) * 0.22;
      const last = i === N - 1;
      if (profileKey === 'ASSET-PMP-001') {
        const ramp = i > 60 ? 1.5 * Math.pow((i - 60) / 83, 0.7) : 0;
        const vr = i > 70 ? 1.65 * Math.pow((i - 70) / 73, 1.2) : 0;
        pts.push({
          t,
          a: last ? 9.8 : 8.3 + day + ramp + rnd() * 0.16,
          v: last ? 4.2 : 2.55 + vr + rnd() * 0.12 + Math.max(0, day) * 0.1,
        });
      } else if (profileKey === 'ASSET-BLW-001') {
        pts.push({
          t,
          a: last ? 7.4 : 7.35 + day * 0.65 + rnd() * 0.14,
          v: last ? 2.1 : 2.05 + rnd() * 0.1 + Math.max(0, day) * 0.08,
        });
      } else if (profileKey === 'ASSET-PMP-002') {
        const ramp = i > 84 ? 3.8 * Math.pow((i - 84) / 59, 0.85) : 0;
        const vr = i > 88 ? 4.1 * Math.pow((i - 88) / 55, 1.1) : 0;
        pts.push({
          t,
          a: last ? 12.4 : 8.55 + day + ramp + rnd() * 0.18,
          v: last ? 6.8 : 2.65 + vr + rnd() * 0.15,
        });
      } else {
        pts.push({
          t,
          a: last ? 6.8 : 6.75 + day * 0.55 + rnd() * 0.12,
          v: last ? 1.9 : 1.85 + rnd() * 0.08,
        });
      }
    }
    return pts;
  }

  const TELEMETRY_PROFILES = {
    'ASSET-PMP-001': {
      id: 'ASSET-PMP-001',
      label: 'Pompa Booster Utama #01 (Ruang Pompa Timur)',
      qr: 'ASSET-PMP-001',
      status: 'warn',
      thr: 9.5,
      aMin: 7,
      aMax: 11,
      vMin: 0,
      vMax: 6,
      alertPrefix: 'Perhatian terpicu ',
      alertSub: 'Arus melewati ambang 9,5 A',
      points: buildPoints('ASSET-PMP-001'),
      sensors: [
        { name: 'Arus Listrik', hw: 'PZEM-004T', val: '9,8', unit: 'A', status: 'warn', comp: 'panel' },
        { name: 'Tegangan', hw: 'PZEM-004T', val: '221', unit: 'V', status: 'ok', comp: 'panel' },
        { name: 'Getaran Motor', hw: 'ADXL345', val: '4,2', unit: 'mm/s', status: 'warn', comp: 'motor' },
        { name: 'Suhu Pompa', hw: 'DS18B20', val: '54,5', unit: '°C', status: 'ok', comp: 'motor' },
        { name: 'Debit Air', hw: 'YF-S201', val: '145', unit: 'L/mnt', status: 'ok', comp: 'pipe' },
        { name: 'Tekanan Pipa', hw: 'Pressure', val: '3,4', unit: 'Bar', status: 'ok', comp: 'pipe' },
      ],
    },
    'ASSET-BLW-001': {
      id: 'ASSET-BLW-001',
      label: 'Blower Aerasi STP #01 (Bak Aerasi Komunal)',
      qr: 'ASSET-BLW-001',
      status: 'ok',
      thr: 9.0,
      aMin: 6,
      aMax: 10,
      vMin: 0,
      vMax: 5,
      alertPrefix: '',
      alertSub: '',
      points: buildPoints('ASSET-BLW-001'),
      sensors: [
        { name: 'Arus Blower', hw: 'PZEM-004T', val: '7,4', unit: 'A', status: 'ok', comp: 'panel' },
        { name: 'Tegangan', hw: 'PZEM-004T', val: '223', unit: 'V', status: 'ok', comp: 'panel' },
        { name: 'Getaran Blower', hw: 'ADXL345', val: '2,1', unit: 'mm/s', status: 'ok', comp: 'motor' },
        { name: 'Suhu Motor', hw: 'DS18B20', val: '46,2', unit: '°C', status: 'ok', comp: 'motor' },
        { name: 'Tekanan Udara', hw: 'Differential', val: '0,45', unit: 'Bar', status: 'ok', comp: 'pipe' },
        { name: 'pH Bak Aerasi', hw: 'pH Probe', val: '7,2', unit: 'pH', status: 'ok', comp: 'tank' },
      ],
    },
    'ASSET-PMP-002': {
      id: 'ASSET-PMP-002',
      label: 'Pompa Distribusi #02 (Ruang Pompa Barat)',
      qr: 'ASSET-PMP-002',
      status: 'crit',
      thr: 9.5,
      aMin: 7,
      aMax: 14,
      vMin: 0,
      vMax: 8,
      alertPrefix: 'Kritis terpicu ',
      alertSub: 'Lonjakan arus di atas 11,5 A',
      points: buildPoints('ASSET-PMP-002'),
      sensors: [
        { name: 'Arus Listrik', hw: 'PZEM-004T', val: '12,4', unit: 'A', status: 'crit', comp: 'panel' },
        { name: 'Tegangan', hw: 'PZEM-004T', val: '209', unit: 'V', status: 'warn', comp: 'panel' },
        { name: 'Getaran Motor', hw: 'ADXL345', val: '6,8', unit: 'mm/s', status: 'crit', comp: 'motor' },
        { name: 'Suhu Pompa', hw: 'DS18B20', val: '78,0', unit: '°C', status: 'crit', comp: 'motor' },
        { name: 'Debit Air', hw: 'YF-S201', val: '96', unit: 'L/mnt', status: 'crit', comp: 'pipe' },
        { name: 'Tekanan Pipa', hw: 'Pressure', val: '2,1', unit: 'Bar', status: 'crit', comp: 'pipe' },
      ],
    },
    'ASSET-RO-001': {
      id: 'ASSET-RO-001',
      label: 'Unit Membran RO #01 (Rumah Filtrasi STP)',
      qr: 'ASSET-RO-001',
      status: 'ok',
      thr: 8.5,
      aMin: 5,
      aMax: 10,
      vMin: 0,
      vMax: 5,
      alertPrefix: '',
      alertSub: '',
      points: buildPoints('ASSET-RO-001'),
      sensors: [
        { name: 'Arus Pompa RO', hw: 'PZEM-004T', val: '6,8', unit: 'A', status: 'ok', comp: 'panel' },
        { name: 'Tekanan Feed', hw: 'Pressure', val: '4,2', unit: 'Bar', status: 'ok', comp: 'pipe' },
        { name: 'Delta-P Filter', hw: 'DP Sensor', val: '0,65', unit: 'Bar', status: 'ok', comp: 'pipe' },
        { name: 'TDS Permeat', hw: 'TDS Probe', val: '68', unit: 'ppm', status: 'ok', comp: 'tank' },
        { name: 'Debit Reuse', hw: 'YF-S201', val: '112', unit: 'L/mnt', status: 'ok', comp: 'pipe' },
        { name: 'pH Air RO', hw: 'pH Probe', val: '7,1', unit: 'pH', status: 'ok', comp: 'tank' },
      ],
    },
  };

  const PFD_STAGES = [
    {
      id: 'pra',
      n: 1,
      title: '1. Pra-Pengolahan (Grease Trap & Equalizing)',
      short: 'Grease Trap, Grit Chamber, Comminutor & Equalizing Tank',
      desc: 'Limbah domestik dapur masuk ke Grease Trap sementara limbah toilet melalui Grit Chamber dan Comminutor menuju Equalizing Tank berkapasitas desain 2 x 1175 m3/hari untuk menstabilkan debit sebelum tahap biologis.',
      qr: 'ASSET-TNK-002',
      hw: 'Ultrasonic Level + YF-S201 Debit',
      keys: ['tandon', 'debit'],
    },
    {
      id: 'bio',
      n: 2,
      title: '2. Biologis Extended Aeration & Lumpur',
      short: 'Blower Pump, Aeration Tank, Sedimentation & Sludge Line',
      desc: 'Blower Aerasi menyuplai oksigen ke Aeration Tank untuk penguraian biologis, berlanjut ke Sedimentation Tank, jalur buangan klorinasi ke Sungai Krukut, serta jalur lumpur ke Sludge Storage dan tangki polimer PD PAL.',
      qr: 'ASSET-BLW-001',
      hw: 'PZEM-004T + ADXL345 + DS18B20 + pH',
      keys: ['arus', 'getar', 'suhu', 'ph'],
    },
    {
      id: 'ro',
      n: 3,
      title: '3. Filtrasi Lanjutan & Reverse Osmosis (RO)',
      short: 'Clarifier, Sand Filter, Carbon Filter, Dosing & RO',
      desc: 'Air dari Intermediate Tank melewati Low Mixing, Clarifier, Sand Filter, Carbon Filter, dan Chlorine Dosing sebelum disaring membran Reverse Osmosis (RO). Sensor Delta-P memicu jadwal backwash otomatis saat filter mulai jenuh.',
      qr: 'ASSET-RO-001',
      hw: 'Differential Pressure (Backwash) + TDS/pH',
      keys: ['dp', 'tekan', 'ph'],
    },
    {
      id: 'reuse',
      n: 4,
      title: '4. Treated Water Tank & Distribusi Reuse',
      short: 'Carwash, Penyiraman Taman & Cooling Tower',
      desc: 'Air olahan RO ditampung di Treated Water Tank yang memenuhi baku mutu Permen LH/BPLH No. 11 Tahun 2025 untuk dipompa kembali ke hidran taman, carwash warga, dan cooling tower sebagai siklus air tertutup.',
      qr: 'ASSET-TNK-001',
      hw: 'Float Level + Pressure + Debit Reuse',
      keys: ['tandon', 'debit', 'tekan'],
    },
  ];

  const BASE_ASSETS = [
    {
      id: 'pmp1',
      qr: 'ASSET-PMP-001',
      name: 'Pompa Booster Utama #01',
      category: 'Pompa Booster',
      location: 'Ruang Pompa Timur · Blok A',
      nodeId: 'ESP32-NODE-01',
      status: 'warn',
      arus: 9.8,
      arusThr: 9.5,
      getar: 4.2,
      suhu: 54.5,
      tekan: 3.4,
      metricSummary: '9,8 A · 4,2 mm/s · 3,4 Bar',
      notes: 'Getaran rumah bearing naik bertahap sejak 19:50 WIB.',
      checks: [
        ['Periksa kebisingan & getaran rumah bearing', true],
        ['Cek kebocoran seal & sambungan pipa', true],
        ['Ukur arus & suhu motor saat beban normal', true],
        ['Kencangkan baut dudukan & kopling', true],
      ],
    },
    {
      id: 'pmp2',
      qr: 'ASSET-PMP-002',
      name: 'Pompa Distribusi #02',
      category: 'Pompa Distribusi',
      location: 'Ruang Pompa Barat · Blok B',
      nodeId: 'ESP32-NODE-02',
      status: 'crit',
      arus: 12.4,
      arusThr: 9.5,
      getar: 6.8,
      suhu: 78.0,
      tekan: 2.1,
      metricSummary: '12,4 A · 78,0 °C · 2,1 Bar',
      notes: 'Lonjakan arus dan suhu casing tinggi. Perlu inspeksi segera.',
      checks: [
        ['Putuskan MCB pompa sebelum pengecekan', true],
        ['Periksa suhu casing & lilitan motor', true],
        ['Cek hambatan pada katup pipa keluar', false],
        ['Uji ulang arus start setelah pendinginan', false],
      ],
    },
    {
      id: 'blw1',
      qr: 'ASSET-BLW-001',
      name: 'Blower Aerasi STP #01',
      category: 'Blower STP',
      location: 'Area Bak Aerasi STP Komunal',
      nodeId: 'ESP32-NODE-03',
      status: 'ok',
      arus: 7.4,
      arusThr: 9.0,
      getar: 2.1,
      suhu: 46.2,
      tekan: 0.45,
      metricSummary: '7,4 A · 2,1 mm/s · 46,2 °C',
      notes: 'Suplai oksigen extended aeration stabil untuk bakteri pengurai.',
      checks: [
        ['Cek ketegangan v-belt dan kebersihan filter hisap', true],
        ['Pantau arus kerja motor pada panel PZEM-004T', true],
        ['Periksa keseragaman gelembung diffuser bak aerasi', false],
        ['Catat pelumas gearbox dan suhu bearing blower', false],
      ],
    },
    {
      id: 'blw2',
      qr: 'ASSET-BLW-002',
      name: 'Blower Aerasi STP #02 (Cadangan)',
      category: 'Blower STP',
      location: 'Area Bak Aerasi STP Komunal',
      nodeId: 'ESP32-NODE-03',
      status: 'ok',
      arus: 0.2,
      arusThr: 9.0,
      getar: 0.3,
      suhu: 32.0,
      tekan: 0.0,
      metricSummary: 'Siaga Rotasi · 32,0 °C',
      notes: 'Unit standby untuk rotasi otomatis tiap 12 jam.',
      checks: [
        ['Putar poros blower manual untuk pastikan bebas macet', true],
        ['Uji nyala bergantian selama 10 menit', false],
        ['Periksa katup check-valve jalur udara', false],
        ['Pastikan panel auto-changeover dalam mode AUTO', false],
      ],
    },
    {
      id: 'flt1',
      qr: 'ASSET-FLT-001',
      name: 'Unit Sand & Carbon Filter #01',
      category: 'Filter & RO',
      location: 'Rumah Filtrasi Lanjutan STP',
      nodeId: 'ESP32-NODE-04',
      status: 'ok',
      arus: 1.8,
      arusThr: 3.5,
      getar: 0.8,
      suhu: 34.5,
      tekan: 2.8,
      metricSummary: 'Delta-P 0,85 Bar · 2,8 Bar',
      notes: 'Filter multimedia pra-RO. Jadwal backwash Karbon aktif besok pagi.',
      checks: [
        ['Catat beda tekanan masuk-keluar (Delta-P)', true],
        ['Lakukan backwash dan rinse sesuai SOP 15 menit', false],
        ['Periksa kebocoran manifold valve multiport', false],
        ['Pastikan kekeruhan outlet jernih sebelum masuk RO', false],
      ],
    },
    {
      id: 'ro1',
      qr: 'ASSET-RO-001',
      name: 'Unit Membran RO #01 (Aqua-Loop)',
      category: 'Filter & RO',
      location: 'Rumah Filtrasi Lanjutan STP',
      nodeId: 'ESP32-NODE-04',
      status: 'ok',
      arus: 6.8,
      arusThr: 8.5,
      getar: 1.9,
      suhu: 38.0,
      tekan: 4.2,
      metricSummary: 'Delta-P 0,65 Bar · TDS 68 ppm',
      notes: 'Produksi air reuse taman dan carwash kualitas jernih.',
      checks: [
        ['Verifikasi TDS air permeat di bawah 150 ppm', true],
        ['Cek tekanan pompa high-pressure & prefilter 5 mikron', true],
        ['Catat debit permeat dan konsentrat pada YF-S201', false],
        ['Periksa injeksi chlorine dosing pra-tandon reuse', false],
      ],
    },
    {
      id: 'tnk1',
      qr: 'ASSET-TNK-001',
      name: 'Treated Water Tank (Reuse #01)',
      category: 'Tangki & Tandon',
      location: 'Zona Utilitas Taman & Carwash',
      nodeId: 'ESP32-NODE-05',
      status: 'ok',
      arus: 0.5,
      arusThr: 2.0,
      getar: 0.2,
      suhu: 29.4,
      tekan: 1.2,
      metricSummary: 'Level 78% · pH 7,2 · Klorin 0,5 mg/L',
      notes: 'Menyuplai jaringan penyiraman taman dan titik cuci kendaraan.',
      checks: [
        ['Cek float switch level penuh dan level batas kering', true],
        ['Ukur cepat sisa klorin bebas dan pH outlet', false],
        ['Periksa saringan hisap jalur menuju pompa taman', false],
        ['Pastikan tutup manhole terkunci aman', false],
      ],
    },
    {
      id: 'tnk2',
      qr: 'ASSET-TNK-002',
      name: 'Equalizing Tank & Grease Trap STP',
      category: 'Tangki & Tandon',
      location: 'Area Pra-Pengolahan STP Barat',
      nodeId: 'ESP32-NODE-05',
      status: 'ok',
      arus: 1.4,
      arusThr: 3.0,
      getar: 0.6,
      suhu: 30.8,
      tekan: 0.4,
      metricSummary: 'Level 64% · Debit 128 L/mnt',
      notes: 'Penyeimbang beban puncak limbah dapur dan toilet warga.',
      checks: [
        ['Ukur ketebalan lapisan lemak pada grease trap', true],
        ['Bersihkan saringan kasar comminutor & grit', false],
        ['Pastikan pompa transfer equalizing bekerja bergantian', false],
        ['Cek sensor level ultrasonik bebas endapan busa', false],
      ],
    },
    {
      id: 'pnl1',
      qr: 'ASSET-PNL-001',
      name: 'Panel Kontrol Utama STP & Booster',
      category: 'Panel MCB',
      location: 'Ruang Pompa Timur · Blok A',
      nodeId: 'ESP32-NODE-01',
      status: 'ok',
      arus: 18.2,
      arusThr: 25.0,
      getar: 0.4,
      suhu: 39.0,
      tekan: 0.0,
      metricSummary: '221 V · 18,2 A · OLED Normal',
      notes: 'Dilengkapi MCB 2 Pole, PZEM-004T, CT Clamp 100A, dan PSU 5V.',
      checks: [
        ['Periksa indikator OLED dan LED status ESP32', true],
        ['Cek suhu busbar serta kekencangan terminal kabel', true],
        ['Pastikan segel enclosure IP65 kering bebas embun', false],
        ['Verifikasi sinkronisasi buffer lokal ke dashboard', false],
      ],
    },
    {
      id: 'pnl2',
      qr: 'ASSET-PNL-002',
      name: 'Panel MCB Blok B #02',
      category: 'Panel MCB',
      location: 'Gardu Distribusi Blok B',
      nodeId: 'ESP32-NODE-06',
      status: 'warn',
      arus: 14.6,
      arusThr: 18.0,
      getar: 0.5,
      suhu: 44.2,
      tekan: 0.0,
      metricSummary: 'Tegangan 207-236 V · Fluktuasi',
      notes: 'Tegangan fasa berfluktuasi saat beban puncak malam hari.',
      checks: [
        ['Periksa kekencangan terminal kabel fasa & netral', true],
        ['Cek posisi CT Clamp pada kabel utama', false],
        ['Catat suhu busbar dan MCB 2 Pole', false],
        ['Pastikan indikator ESP32 sinkron ke server', false],
      ],
    },
    {
      id: 'pnl3',
      qr: 'ASSET-PNL-003',
      name: 'Panel Filtrasi & Dosing Pump #03',
      category: 'Panel MCB',
      location: 'Rumah Filtrasi Lanjutan STP',
      nodeId: 'ESP32-NODE-04',
      status: 'ok',
      arus: 8.6,
      arusThr: 14.0,
      getar: 0.3,
      suhu: 36.4,
      tekan: 0.0,
      metricSummary: '222 V · 8,6 A · Dosing Aktif',
      notes: 'Mengatur relay otomatis backwash filter dan pompa klorin.',
      checks: [
        ['Uji timer otomatis siklus backwash harian', true],
        ['Periksa level tangki larutan klorin & polimer', true],
        ['Bersihkan debu kisi ventilasi box IP65', false],
        ['Ukur tegangan keluaran adaptor 5V kontroler', false],
      ],
    },
    {
      id: 'pmp3',
      qr: 'ASSET-PMP-003',
      name: 'Pompa Transfer Reuse Taman & Carwash',
      category: 'Pompa Distribusi',
      location: 'Zona Utilitas Taman & Carwash',
      nodeId: 'ESP32-NODE-05',
      status: 'ok',
      arus: 5.9,
      arusThr: 8.5,
      getar: 1.7,
      suhu: 43.0,
      tekan: 3.1,
      metricSummary: '5,9 A · 1,7 mm/s · 3,1 Bar',
      notes: 'Mendistribusikan 2.400 L/hari air daur ulang untuk fasilitas umum.',
      checks: [
        ['Cek pressure switch cut-in dan cut-out hidran taman', true],
        ['Periksa suara bantalan motor dan kerapatan union pipa', true],
        ['Pastikan non-return valve menutup sempurna saat mati', false],
        ['Catat meteran kubikasi outlet air reuse harian', false],
      ],
    },
  ];

  const BASE_TICKETS = [
    {
      id: 'TKT-2611-014',
      assetKey: 'pmp2',
      qr: 'ASSET-PMP-002',
      assetName: 'Pompa Distribusi #02',
      title: 'Lonjakan Arus & Suhu Berlebih',
      level: 'crit',
      stage: 1,
      tech: 'Rivaldi G.',
      detectedAt: '20:42',
      statusText: 'Menunggu Inspeksi Lapangan',
      notes: 'Arus terukur 12,4 A (ambang 9,5 A) dengan suhu casing 78,0 °C.',
      photoUrl: '',
      photoTime: '',
      closedAt: '',
    },
    {
      id: 'TKT-2611-012',
      assetKey: 'pmp1',
      qr: 'ASSET-PMP-001',
      assetName: 'Pompa Booster Utama #01',
      title: 'Getaran Bearing Meningkat',
      level: 'warn',
      stage: 3,
      tech: 'Galih A.',
      detectedAt: '19:50',
      statusText: 'Bukti Foto Diunggah (Perlu Verifikasi)',
      notes: 'Bearing sisi kopling diberi pelumas tambahan dan baut dikencangkan.',
      photoUrl: 'assets/foto-bearing-pompa.jpg',
      photoTime: '21:48',
      closedAt: '',
    },
    {
      id: 'TKT-2611-015',
      assetKey: 'pnl2',
      qr: 'ASSET-PNL-002',
      assetName: 'Panel MCB Blok B #02',
      title: 'Tegangan Berfluktuasi',
      level: 'warn',
      stage: 0,
      tech: '',
      detectedAt: '21:15',
      statusText: 'Menunggu Penugasan',
      notes: 'Pembacaan PZEM-004T fluktuatif antara 207 V hingga 236 V.',
      photoUrl: '',
      photoTime: '',
      closedAt: '',
    },
  ];

  const BASE_SCHEDULES = [
    {
      id: 'SCH-001',
      title: 'Backwash Sand Filter #01',
      qr: 'ASSET-FLT-001',
      assetName: 'Unit Sand & Carbon Filter #01',
      interval: 'Setiap 3 Hari',
      nextDate: '01 Des 2026',
      assignee: 'Galih A.',
      status: 'Terjadwal',
      notes: 'Bilas balik 15 menit saat Delta-P mendekati 1,0 Bar.',
    },
    {
      id: 'SCH-002',
      title: 'Backwash Carbon Filter #01',
      qr: 'ASSET-FLT-001',
      assetName: 'Unit Sand & Carbon Filter #01',
      interval: 'Setiap 7 Hari',
      nextDate: '30 Nov 2026',
      assignee: 'Rivaldi G.',
      status: 'Jatuh Tempo',
      notes: 'Pastikan sisa klorin inlet terjaga agar media karbon aktif awet.',
    },
    {
      id: 'SCH-003',
      title: 'Flushing Membran RO #01',
      qr: 'ASSET-RO-001',
      assetName: 'Unit Membran RO #01 (Aqua-Loop)',
      interval: 'Mingguan',
      nextDate: '03 Des 2026',
      assignee: 'Fariz I.',
      status: 'Terjadwal',
      notes: 'Bilas permeat bertekanan rendah selama 10 menit mencegah scaling.',
    },
    {
      id: 'SCH-004',
      title: 'Pembersihan Grease Trap & Grit',
      qr: 'ASSET-TNK-002',
      assetName: 'Equalizing Tank & Grease Trap STP',
      interval: 'Mingguan',
      nextDate: '29 Nov 2026',
      assignee: 'Sofia I.',
      status: 'Selesai',
      notes: 'Lapisan lemak terangkat sempurna, aliran inlet dapur lancar.',
    },
    {
      id: 'SCH-005',
      title: 'Cek V-Belt & Filter Udara Blower STP #01',
      qr: 'ASSET-BLW-001',
      assetName: 'Blower Aerasi STP #01',
      interval: 'Bulanan',
      nextDate: '08 Des 2026',
      assignee: 'Rivaldi G.',
      status: 'Terjadwal',
      notes: 'Inspeksi visual v-belt dan penggantian saringan udara masuk.',
    },
  ];

  const BASE_LAB_LOGS = [
    {
      id: 'LAB-2026-11',
      date: '2026-11-28',
      dateLabel: '28 Nov 2026',
      point: 'Outlet Treated Water & RO (Reuse Taman & Carwash)',
      labName: 'Lab Lingkungan Terakreditasi KAN',
      ph: 7.2,
      bod: 6.4,
      cod: 24.0,
      tss: 11.0,
      fecal: 38,
      chlorine: 0.45,
      notes: 'Layak guna ulang penuh untuk penyiraman taman & carwash.',
    },
    {
      id: 'LAB-2026-10',
      date: '2026-10-29',
      dateLabel: '29 Okt 2026',
      point: 'Outlet Treated Water & RO (Reuse Taman & Carwash)',
      labName: 'Lab Lingkungan Terakreditasi KAN',
      ph: 7.4,
      bod: 7.8,
      cod: 29.5,
      tss: 14.0,
      fecal: 54,
      chlorine: 0.52,
      notes: 'Parameter stabil di bawah ambang Permen LH/BPLH 11/2025.',
    },
    {
      id: 'LAB-2026-09',
      date: '2026-09-26',
      dateLabel: '26 Sep 2026',
      point: 'Outlet Effluent STP (Pra-Optimasi Filter)',
      labName: 'Lab Lingkungan Terakreditasi KAN',
      ph: 7.6,
      bod: 13.8,
      cod: 64.0,
      tss: 33.0,
      fecal: 145,
      chlorine: 0.65,
      notes: 'BOD & TSS melebihi ambang reuse sebelum backwash media karbon dan penyesuaian aerasi.',
    },
    {
      id: 'LAB-2026-08',
      date: '2026-08-28',
      dateLabel: '28 Agu 2026',
      point: 'Outlet Treated Water & RO (Reuse Taman & Carwash)',
      labName: 'Lab Lingkungan Terakreditasi KAN',
      ph: 7.1,
      bod: 8.2,
      cod: 34.0,
      tss: 16.0,
      fecal: 62,
      chlorine: 0.48,
      notes: 'Sampling rutin triwulanan arsip pengelola dan audit GREENSHIP.',
    },
  ];

  function createInitialStore() {
    return {
      assets: BASE_ASSETS.map((a) => ({
        ...a,
        checks: a.checks.map(([label, done]) => [label, done]),
      })),
      tickets: BASE_TICKETS.map((t) => ({ ...t })),
      schedules: BASE_SCHEDULES.map((s) => ({ ...s })),
      labLogs: BASE_LAB_LOGS.map((l) => ({ ...l })),
      reuseCalc: { residents: 100, reusePct: 20 },
    };
  }

  function evaluateLabCompliance(log) {
    const statuses = {};
    const failedKeys = [];
    const lim = PERMEN_2025_LIMITS;

    if (log.ph < lim.ph.min || log.ph > lim.ph.max) {
      statuses.ph = 'crit';
      failedKeys.push('ph');
    } else if (log.ph < lim.ph.min + 0.3 || log.ph > lim.ph.max - 0.3) {
      statuses.ph = 'warn';
    } else {
      statuses.ph = 'ok';
    }

    ['bod', 'cod', 'tss', 'fecal', 'chlorine'].forEach((k) => {
      const val = Number(log[k]);
      const max = lim[k].max;
      if (val > max) {
        statuses[k] = 'crit';
        failedKeys.push(k);
      } else if (val >= max * 0.85) {
        statuses[k] = 'warn';
      } else {
        statuses[k] = 'ok';
      }
    });

    return {
      compliant: failedKeys.length === 0,
      failedKeys,
      statuses,
    };
  }

  function computeReuseSavings(residents, reusePct) {
    const res = Math.max(10, Math.min(5000, Number(residents) || 100));
    const pct = Math.max(5, Math.min(45, Number(reusePct) || 20));
    const dailyTotalL = Math.round(res * 120);
    const dailyReuseL = Math.round(dailyTotalL * (pct / 100));
    const monthlyM3 = Number(((dailyReuseL * 30) / 1000).toFixed(1));
    const yearlyM3 = Number(((dailyReuseL * 365) / 1000).toFixed(1));
    return {
      residents: res,
      reusePct: pct,
      freshPct: 100 - pct,
      dailyTotalL,
      dailyReuseL,
      monthlyM3,
      yearlyM3,
    };
  }

  function renderQrSvg(code) {
    const size = 25;
    const grid = Array.from({ length: size }, () => Array(size).fill(false));
    const drawFinder = (r0, c0) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const outer = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = outer || inner;
        }
      }
    };
    drawFinder(1, 1);
    drawFinder(1, size - 8);
    drawFinder(size - 8, 1);

    for (let i = 8; i < size - 8; i++) {
      grid[6][i] = i % 2 === 0;
      grid[i][6] = i % 2 === 0;
    }

    let hash = 2166136261;
    const str = String(code || 'ASSET-TERAS');
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }

    for (let r = 1; r < size - 1; r++) {
      for (let c = 1; c < size - 1; c++) {
        const inTL = r < 9 && c < 9;
        const inTR = r < 9 && c > size - 10;
        const inBL = r > size - 10 && c < 9;
        if (inTL || inTR || inBL || r === 6 || c === 6) continue;
        hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
        grid[r][c] = ((hash >>> 24) & 1) === 1;
      }
    }

    let rects = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c]) {
          rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#0F294A"/>`;
        }
      }
    }
    return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Kode QR ${str}"><rect width="${size}" height="${size}" fill="#FFFFFF"/>${rects}</svg>`;
  }

  window.TERAS_DATA = {
    DEMO_ACCOUNTS,
    TECHNICIANS,
    ASSET_CATEGORIES,
    PERMEN_2025_LIMITS,
    TELEMETRY_PROFILES,
    PFD_STAGES,
    createInitialStore,
    evaluateLabCompliance,
    computeReuseSavings,
    renderQrSvg,
  };
})();
