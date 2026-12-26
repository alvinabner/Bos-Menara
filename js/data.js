/* ==========================================================================
   BOS MENARA — Game Data, Width/Parking Tiers, Balance & Formatting
   ========================================================================== */

(function (global) {
  'use strict';

  const MAX_FLOORS = 150;
  const RUKO_PER_WING = 4; // 4 ruko -> 1 core tangga/eskalator/lift -> repeat!
  const MAX_WIDTH_TIER = 3; // 1=4 ruko, 2=8 ruko, 3=12 ruko
  const MAX_SLOTS_PER_FLOOR = RUKO_PER_WING * MAX_WIDTH_TIER; // 12
  const SAVE_KEY = 'bos_menara_save_v2';
  const OLD_SAVE_KEY = 'bos_menara_save_v1';

  // Formatting Indonesian Rupiah compactly
  function formatMoney(amount, short = true) {
    if (!Number.isFinite(amount)) return 'Rp 0';
    const sign = amount < 0 ? '-' : '';
    const abs = Math.abs(amount);
    if (!short || abs < 10000) {
      return sign + 'Rp ' + Math.round(abs).toLocaleString('id-ID');
    }
    const units = [
      { v: 1e18, s: 'Qn' },
      { v: 1e15, s: 'Kt' },
      { v: 1e12, s: 'T' },
      { v: 1e9, s: 'M' },
      { v: 1e6, s: 'jt' },
      { v: 1e3, s: 'rb' },
    ];
    for (let i = 0; i < units.length; i++) {
      if (abs >= units[i].v) {
        const val = abs / units[i].v;
        const decimals = val >= 100 ? 0 : val >= 10 ? 1 : 2;
        const formatted = val.toFixed(decimals).replace(/\.0+$|(\.[0-9]*[1-9])0+$/, '$1').replace('.', ',');
        return `${sign}Rp ${formatted} ${units[i].s}`;
      }
    }
    return sign + 'Rp ' + Math.round(abs).toLocaleString('id-ID');
  }

  function formatNumber(n) {
    return Math.round(Number(n) || 0).toLocaleString('id-ID');
  }

  // Stand / Tenant Catalog (16 jenis stand)
  const STAND_TYPES = [
    {
      id: 'minimarket', name: 'Minimarket', category: 'Retail', minFloor: 1,
      baseCost: 1800, baseIncome: 68, visitPay: 110, visitDuration: 3.4,
      happinessBonus: 2, capacity: 4, icon: '🛒', color: '#10b981',
      wallColor: '#e8faf3', accentColor: '#059669', activity: 'shop',
      desc: 'Belanja cepat kebutuhan harian, trafik tinggi.',
    },
    {
      id: 'atk', name: 'Toko Alat Tulis', category: 'Edukasi', minFloor: 1,
      baseCost: 2200, baseIncome: 82, visitPay: 135, visitDuration: 4.0,
      happinessBonus: 3, capacity: 3, icon: '✏️', color: '#f59e0b',
      wallColor: '#fffbeb', accentColor: '#d97706', activity: 'browse',
      desc: 'Buku catatan, pulpen, dan perlengkapan kerja rapi.',
    },
    {
      id: 'foodcourt', name: 'Foodcourt', category: 'Kuliner', minFloor: 1,
      baseCost: 2800, baseIncome: 112, visitPay: 175, visitDuration: 5.5,
      happinessBonus: 6, capacity: 5, icon: '🍜', color: '#ef4444',
      wallColor: '#fef2f2', accentColor: '#dc2626', activity: 'eat',
      desc: 'Pusat kuliner ramai, bikin pengunjung betah & kenyang!',
    },
    {
      id: 'cafe', name: 'Kafe', category: 'Kuliner', minFloor: 1,
      baseCost: 3200, baseIncome: 128, visitPay: 205, visitDuration: 5.0,
      happinessBonus: 8, capacity: 4, icon: '☕', color: '#92400e',
      wallColor: '#fdf6ee', accentColor: '#b45309', activity: 'sip',
      desc: 'Kopi hangat & suasana estetik, dongkrak kebahagiaan.',
    },
    {
      id: 'buku', name: 'Toko Buku', category: 'Edukasi', minFloor: 1,
      baseCost: 3500, baseIncome: 136, visitPay: 215, visitDuration: 5.8,
      happinessBonus: 7, capacity: 4, icon: '📚', color: '#2563eb',
      wallColor: '#eff6ff', accentColor: '#1d4ed8', activity: 'read',
      desc: 'Rak kayu tinggi penuh buku & sudut baca tenang.',
    },
    {
      id: 'baju', name: 'Toko Baju', category: 'Fashion', minFloor: 1,
      baseCost: 4000, baseIncome: 162, visitPay: 260, visitDuration: 4.8,
      happinessBonus: 5, capacity: 4, icon: '👗', color: '#ec4899',
      wallColor: '#fdf2f8', accentColor: '#db2777', activity: 'fashion',
      desc: 'Koleksi busana trendi dengan rak & cermin pas.',
    },
    {
      id: 'wfh', name: 'Tempat WFH', category: 'Bisnis', minFloor: 2,
      baseCost: 5200, baseIncome: 225, visitPay: 330, visitDuration: 7.2,
      happinessBonus: 6, capacity: 4, icon: '💻', color: '#06b6d4',
      wallColor: '#ecfeff', accentColor: '#0891b2', activity: 'type',
      desc: 'Coworking space nyaman dengan Wi-Fi ngebut & colokan.',
    },
    {
      id: 'kantor', name: 'Kantor', category: 'Bisnis', minFloor: 2,
      baseCost: 6400, baseIncome: 290, visitPay: 420, visitDuration: 8.0,
      happinessBonus: 3, capacity: 4, icon: '🏢', color: '#475569',
      wallColor: '#f1f5f9', accentColor: '#334155', activity: 'type',
      desc: 'Ruang kantor profesional dengan pemasukan stabil.',
    },
    {
      id: 'perhiasan', name: 'Perhiasan', category: 'Mewah', minFloor: 3,
      baseCost: 9200, baseIncome: 440, visitPay: 780, visitDuration: 4.5,
      happinessBonus: 7, capacity: 3, icon: '💎', color: '#7c3aed',
      wallColor: '#f5f3ff', accentColor: '#6d28d9', activity: 'sparkle',
      desc: 'Etalase emas & berlian berkilau, untung besar!',
    },
    {
      id: 'elektronik', name: 'Toko Elektronik', category: 'Tech', minFloor: 5,
      baseCost: 11500, baseIncome: 530, visitPay: 860, visitDuration: 5.0,
      happinessBonus: 5, capacity: 3, icon: '📱', color: '#0284c7',
      wallColor: '#f0f9ff', accentColor: '#0369a1', activity: 'browse',
      desc: 'Gadget, laptop, dan TV pintar terbaru.',
    },
    {
      id: 'gym', name: 'Studio Gym', category: 'Gaya Hidup', minFloor: 6,
      baseCost: 13800, baseIncome: 640, visitPay: 950, visitDuration: 6.5,
      happinessBonus: 10, capacity: 4, icon: '🏋️', color: '#f97316',
      wallColor: '#fff7ed', accentColor: '#ea580c', activity: 'workout',
      desc: 'Alat fitness modern untuk energi & mood prima.',
    },
    {
      id: 'game', name: 'Arena Game', category: 'Hiburan', minFloor: 8,
      baseCost: 16800, baseIncome: 790, visitPay: 1150, visitDuration: 5.8,
      happinessBonus: 13, capacity: 5, icon: '🕹️', color: '#8b5cf6',
      wallColor: '#eef2ff', accentColor: '#6366f1', activity: 'play',
      desc: 'Arcade neon seru! Pengunjung super senang.',
    },
    {
      id: 'bioskop', name: 'Bioskop Mini', category: 'Hiburan', minFloor: 12,
      baseCost: 22500, baseIncome: 1080, visitPay: 1620, visitDuration: 7.5,
      happinessBonus: 14, capacity: 5, icon: '🎬', color: '#b91c1c',
      wallColor: '#fef2f2', accentColor: '#991b1b', activity: 'watch',
      desc: 'Layar lebar & kursi empuk untuk hiburan premium.',
    },
    {
      id: 'spa', name: 'Spa & Relaksasi', category: 'Mewah', minFloor: 18,
      baseCost: 30000, baseIncome: 1460, visitPay: 2250, visitDuration: 6.8,
      happinessBonus: 16, capacity: 3, icon: '🧖', color: '#14b8a6',
      wallColor: '#f0fdfa', accentColor: '#0d9488', activity: 'relax',
      desc: 'Aroma terapi & bambu zen, tingkatkan kepuasan drastis.',
    },
    {
      id: 'hotel', name: 'Suite Hotel', category: 'Akomodasi', minFloor: 25,
      baseCost: 42000, baseIncome: 2050, visitPay: 3300, visitDuration: 8.5,
      happinessBonus: 15, capacity: 3, icon: '🛏️', color: '#1e3a8a',
      wallColor: '#eff6ff', accentColor: '#1e40af', activity: 'relax',
      desc: 'Kamar mewah dengan pemandangan kota menakjubkan.',
    },
    {
      id: 'penthouse', name: 'Penthouse VIP', category: 'Mewah', minFloor: 40,
      baseCost: 68000, baseIncome: 3500, visitPay: 5600, visitDuration: 8.0,
      happinessBonus: 22, capacity: 3, icon: '👑', color: '#ca8a04',
      wallColor: '#fefce8', accentColor: '#a16207', activity: 'sparkle',
      desc: 'Ruang sultan dengan lampu kristal & profit luar biasa!',
    },
  ];

  const STAND_MAP = Object.fromEntries(STAND_TYPES.map((s) => [s.id, s]));

  // Upgrade Lebar Gedung Menyamping: 4 -> 8 -> 12 ruko (per 4 ruko + 1 Core Tangga/Eskalator/Lift)
  const WIDTH_TIERS = [
    { tier: 1, ruko: 4, cores: 1, cost: 0, label: 'Standar (4 Ruko + 1 Tangga)' },
    { tier: 2, ruko: 8, cores: 2, cost: 35000, label: 'Lebar (8 Ruko + 2 Tangga)' },
    { tier: 3, ruko: 12, cores: 3, cost: 450000, label: 'Mega (12 Ruko + 3 Tangga)' },
  ];

  // Upgrade Lebar Parkir (menyamping)
  const PARKING_WIDTH_LEVELS = [
    { level: 1, baysPerDeck: 4, widthPx: 304, feeMult: 1.0, cost: 0, label: 'Parkir 4 Slot/Lantai' },
    { level: 2, baysPerDeck: 6, widthPx: 416, feeMult: 1.45, cost: 9000, label: 'Parkir 6 Slot/Lantai' },
    { level: 3, baysPerDeck: 8, widthPx: 528, feeMult: 2.1, cost: 65000, label: 'Parkir 8 Slot/Lantai' },
    { level: 4, baysPerDeck: 10, widthPx: 640, feeMult: 3.0, cost: 520000, label: 'Parkir 10 Slot/Lantai' },
  ];

  // Upgrade Tingkat Parkir (ke atas)
  const PARKING_HEIGHT_LEVELS = [
    { level: 1, levelsHigh: 1, baseFee: 350, autoCollect: false, cost: 0, label: 'Lahan Dasar (1 Lantai)' },
    { level: 2, levelsHigh: 2, baseFee: 780, autoCollect: true, cost: 16000, label: 'Gedung Parkir 2 Tingkat' },
    { level: 3, levelsHigh: 3, baseFee: 1900, autoCollect: true, cost: 95000, label: 'Gedung Parkir 3 Tingkat' },
    { level: 4, levelsHigh: 4, baseFee: 5200, autoCollect: true, cost: 550000, label: 'Gedung Parkir 4 Tingkat' },
    { level: 5, levelsHigh: 5, baseFee: 16500, autoCollect: true, cost: 3800000, label: 'Gedung Parkir 5 Tingkat' },
    { level: 6, levelsHigh: 6, baseFee: 58000, autoCollect: true, cost: 28000000, label: 'Menara Parkir 6 Tingkat' },
  ];

  // Global Lift Speed Levels
  const LIFT_SPEED_LEVELS = [
    { level: 1, speed: 3.1, capacity: 4, cost: 0, label: 'Lift Standar' },
    { level: 2, speed: 4.8, capacity: 6, cost: 9000, label: 'Lift Cepat' },
    { level: 3, speed: 7.2, capacity: 8, cost: 45000, label: 'Lift Ekspres' },
    { level: 4, speed: 10.5, capacity: 12, cost: 280000, label: 'Lift Turbo' },
    { level: 5, speed: 15.0, capacity: 16, cost: 2200000, label: 'Lift Hyperloop' },
  ];

  // Balance formulas tuned smoothly for floors 1..150
  function floorCostMult(floorNum) {
    return Math.pow(1.125, Math.max(0, floorNum - 1));
  }

  function floorIncomeMult(floorNum) {
    return Math.pow(1.138, Math.max(0, floorNum - 1));
  }

  const LEVEL_INCOME_MULT = [1, 1.85, 3.1, 4.9, 7.6];
  const LEVEL_UPGRADE_COST_MULT = [0, 1.15, 2.25, 4.1, 7.2];
  const MAX_STAND_LEVEL = 5;

  function getFloorUnlockCost(floorNum) {
    if (floorNum <= 1) return 0;
    return Math.round(4800 * Math.pow(1.128, floorNum - 2) * (1 + (floorNum - 2) * 0.045));
  }

  function getStandBuildCost(standId, floorNum) {
    const s = STAND_MAP[standId];
    if (!s) return 0;
    return Math.round(s.baseCost * floorCostMult(floorNum));
  }

  function getStandUpgradeCost(standId, floorNum, currentLevel) {
    if (currentLevel >= MAX_STAND_LEVEL) return Infinity;
    const s = STAND_MAP[standId];
    if (!s) return Infinity;
    return Math.round(s.baseCost * floorCostMult(floorNum) * LEVEL_UPGRADE_COST_MULT[currentLevel]);
  }

  function getStandBaseIncome(standId, floorNum, level) {
    const s = STAND_MAP[standId];
    if (!s) return 0;
    const lvlIdx = Math.max(0, Math.min(MAX_STAND_LEVEL - 1, (level || 1) - 1));
    return s.baseIncome * floorIncomeMult(floorNum) * LEVEL_INCOME_MULT[lvlIdx];
  }

  function getStandVisitPay(standId, floorNum, level) {
    const s = STAND_MAP[standId];
    if (!s) return 0;
    const lvlIdx = Math.max(0, Math.min(MAX_STAND_LEVEL - 1, (level || 1) - 1));
    return Math.round(s.visitPay * floorIncomeMult(floorNum) * LEVEL_INCOME_MULT[lvlIdx]);
  }

  function getEscalatorCost(floorNum, coreIdx = 0) {
    return Math.round(2400 * Math.pow(1.12, Math.max(0, floorNum - 1)) * (1 + coreIdx * 0.25));
  }

  function getLiftCost(floorNum, coreIdx = 0) {
    return Math.round(4200 * Math.pow(1.124, Math.max(0, floorNum - 1)) * (1 + coreIdx * 0.28));
  }

  const MILESTONES = [
    { floor: 2, title: 'Ruko Bertingkat!', reward: 4000, msg: 'Lantai 2 berdiri! Cek Tempat WFH & Kantor.' },
    { floor: 5, title: 'Plaza Mini', reward: 15000, msg: '5 lantai aktif! Toko Elektronik terbuka.' },
    { floor: 10, title: 'Menara Kota', reward: 65000, msg: '10 lantai megah! Pengunjung makin ramai.' },
    { floor: 20, title: 'Pusat Bisnis', reward: 450000, msg: '20 lantai! Kamu bos properti sejati.' },
    { floor: 35, title: 'Pencakar Langit', reward: 4000000, msg: '35 lantai menembus awan!' },
    { floor: 50, title: 'Setengah Puncak', reward: 45000000, msg: '50 lantai! 1/3 jalan menuju puncak 150!' },
    { floor: 75, title: 'Ikon Metropolitan', reward: 850000000, msg: '75 lantai! Separuh perjalanan ke 150!' },
    { floor: 100, title: 'Menara 100 Lantai', reward: 22000000000, msg: '100 lantai!! Legenda arsitektur!' },
    { floor: 125, title: 'Raja Langit', reward: 750000000000, msg: 'Tinggal 25 lantai lagi ke puncak!' },
    { floor: 150, title: 'Puncak Bos Menara!', reward: 50000000000000, msg: 'SELAMAT! Seluruh 150 lantai selesai dibangun!' },
  ];

  const VISITOR_SHIRTS = ['#e11d48', '#2563eb', '#059669', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#4f46e5', '#ea580c', '#16a34a', '#475569'];
  const VISITOR_SKINS = ['#f5d0b5', '#eab696', '#d89b72', '#c07e53', '#f7dcc8'];
  const VISITOR_HAIRS = ['#1f2937', '#3f2718', '#5c3a21', '#111827', '#6b4423', '#7c2d12'];
  const CAR_COLORS = ['#ef4444', '#3b82f6', '#f8fafc', '#1e293b', '#eab308', '#10b981', '#8b5cf6', '#f97316', '#ec4899', '#64748b'];

  const FLOOR_THEMES = [
    { min: 1, max: 9, name: 'Area Ruko & Lobi', trim: '#e2e8f0' },
    { min: 10, max: 29, name: 'Zona Mall Modern', trim: '#dbeafe' },
    { min: 30, max: 59, name: 'Zona Bisnis & Hiburan', trim: '#fef3c7' },
    { min: 60, max: 99, name: 'Zona Langit Premium', trim: '#ede9fe' },
    { min: 100, max: 149, name: 'Zona Pencakar Awan', trim: '#fae8ff' },
    { min: 150, max: 150, name: 'Puncak Bos Menara', trim: '#fef08a' },
  ];

  // Label nama blok/sayap (0=Kanan dekat parkir, 1=Tengah, 2=Pojok Kiri)
  const WING_NAMES = ['Kanan', 'Tengah', 'Pojok Kiri'];
  const WING_EXPAND_BASE_COST = [0, 35000, 145000];

  function getWingExpandCost(floorNum, wingIdx) {
    if (wingIdx <= 0) return getFloorUnlockCost(floorNum);
    const base = WING_EXPAND_BASE_COST[wingIdx] || 145000;
    return Math.round(base * Math.pow(1.115, Math.max(0, floorNum - 1)));
  }

  function getFloorTheme(floorNum) {
    return FLOOR_THEMES.find((t) => floorNum >= t.min && floorNum <= t.max) || FLOOR_THEMES[0];
  }

  function getSlotLabel(floorNum, slotIdx) {
    return `${floorNum}${String.fromCharCode(65 + slotIdx)}`; // 1A..1L
  }

  global.BM_DATA = {
    MAX_FLOORS,
    RUKO_PER_WING,
    MAX_WIDTH_TIER,
    MAX_SLOTS_PER_FLOOR,
    SAVE_KEY,
    OLD_SAVE_KEY,
    MAX_STAND_LEVEL,
    STAND_TYPES,
    STAND_MAP,
    WIDTH_TIERS,
    WING_NAMES,
    PARKING_WIDTH_LEVELS,
    PARKING_HEIGHT_LEVELS,
    LIFT_SPEED_LEVELS,
    MILESTONES,
    VISITOR_SHIRTS,
    VISITOR_SKINS,
    VISITOR_HAIRS,
    CAR_COLORS,
    formatMoney,
    formatNumber,
    floorCostMult,
    floorIncomeMult,
    getFloorUnlockCost,
    getWingExpandCost,
    getStandBuildCost,
    getStandUpgradeCost,
    getStandBaseIncome,
    getStandVisitPay,
    getEscalatorCost,
    getLiftCost,
    getFloorTheme,
    getSlotLabel,
  };
})(window);
