/* ==========================================================================
   BOS MENARA — Core Simulation Engine
   - Ekspansi PER LANTAI & KE KIRI (dekat Parkir di kanan tetap diam!)
   - Tiap blok/sayap = 4 ruko + 1 Core (Tangga/Eskalator/Lift)
   - Wing 0 = Kanan (default), Wing 1 = Tengah, Wing 2 = Pojok Kiri
   - Buka lantai baru hanya membuka 1 blok (4 ruko) — bebas pilih blok mana
     selama ada blok penopang di lantai bawahnya!
   ========================================================================== */

(function (global) {
  'use strict';

  const D = global.BM_DATA;

  const LAYOUT = {
    FLOOR_H: 94,
    SLAB_H: 10,
    SLOT_W: 138,
    CORE_W: 146,
    WING_W: 4 * 138 + 146, // 698px per blok
    RIGHT_X: 349, // Sisi kanan gedung tetap menempel dekat Gedung Parkir!
    PARK_DECK_H: 66,
    PARK_GAP: 46,
    STREET_Y: 0,

    // Fixed geometry for ALL 3 wing columns growing TO THE LEFT:
    // Wing 0 (Kanan):      -349 .. +349
    // Wing 1 (Tengah):    -1047 .. -349
    // Wing 2 (Pojok Kiri):-1745 .. -1047
    getGeometry(maxWidthTier = 1, parkWidthLevel = 1, parkHeightLevel = 1) {
      const wt = Math.max(1, Math.min(D.MAX_WIDTH_TIER, maxWidthTier || 1));
      const pW = D.PARKING_WIDTH_LEVELS[Math.max(0, Math.min(D.PARKING_WIDTH_LEVELS.length - 1, parkWidthLevel - 1))];
      const pH = D.PARKING_HEIGHT_LEVELS[Math.max(0, Math.min(D.PARKING_HEIGHT_LEVELS.length - 1, parkHeightLevel - 1))];

      const wingLefts = [];
      const wingRights = [];
      const wingCenters = [];
      const slotLefts = [];
      const slotCenters = [];
      const coreLefts = [];
      const coreCenters = [];
      const stairsXs = [];
      const escalatorXs = [];
      const liftXs = [];

      for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
        const wr = this.RIGHT_X - w * this.WING_W;
        const wl = wr - this.WING_W;
        wingLefts.push(wl);
        wingRights.push(wr);
        wingCenters.push(wl + this.WING_W * 0.5);

        for (let r = 0; r < D.RUKO_PER_WING; r++) {
          const sx = wl + r * this.SLOT_W;
          slotLefts.push(sx);
          slotCenters.push(sx + this.SLOT_W * 0.5);
        }
        const cx = wl + D.RUKO_PER_WING * this.SLOT_W;
        coreLefts.push(cx);
        coreCenters.push(cx + this.CORE_W * 0.5);
        stairsXs.push(cx + 24);
        escalatorXs.push(cx + 73);
        liftXs.push(cx + 122);
      }

      const leftX = this.RIGHT_X - wt * this.WING_W;
      const rightX = this.RIGHT_X;
      const towerW = wt * this.WING_W;
      const parkX = rightX + this.PARK_GAP;

      return {
        widthTier: wt,
        rukoCount: wt * D.RUKO_PER_WING,
        coreCount: wt,
        leftX,
        rightX,
        towerW,
        wingLefts,
        wingRights,
        wingCenters,
        slotLefts,
        slotCenters,
        coreLefts,
        coreCenters,
        stairsXs,
        escalatorXs,
        liftXs,
        parkX,
        parkW: pW.widthPx,
        parkBays: pW.baysPerDeck,
        parkDecks: pH.levelsHigh,
        parkFee: Math.round(pH.baseFee * pW.feeMult),
        parkAutoCollect: pH.autoCollect,
      };
    },
  };

  function getWingOfSlot(slotIdx) {
    return Math.floor(slotIdx / D.RUKO_PER_WING);
  }

  function getWingOfX(x) {
    const raw = Math.floor((LAYOUT.RIGHT_X - x) / LAYOUT.WING_W);
    return Math.max(0, Math.min(D.MAX_WIDTH_TIER - 1, raw));
  }

  function createEmptyCore() {
    return { escalator: false, lift: false };
  }

  function createEmptyFloor(floorNum) {
    return {
      num: floorNum,
      unlocked: floorNum === 1,
      wings: [floorNum === 1, false, false], // [Kanan, Tengah, Pojok Kiri]
      slots: Array(D.MAX_SLOTS_PER_FLOOR).fill(null),
      cores: Array.from({ length: D.MAX_WIDTH_TIER }, createEmptyCore),
    };
  }

  function createDefaultState() {
    const floors = [];
    for (let f = 1; f <= D.MAX_FLOORS; f++) floors.push(createEmptyFloor(f));
    return {
      version: 3,
      cash: 12000,
      totalEarned: 12000,
      parkingCash: 0,
      parkingWidthLevel: 1,
      parkingHeightLevel: 1,
      widthTier: 1, // derived max wing span across floors for leaderboard/UI compat
      liftSpeedLevel: 1,
      maxBuiltFloor: 1,
      happiness: 78,
      totalVisitorsServed: 0,
      totalCarsServed: 0,
      dayTime: 0.28,
      autoDayCycle: true,
      speed: 1,
      milestonesClaimed: [],
      reached150: false,
      lastSaveTime: Date.now(),
      floors,
    };
  }

  function migrateFloor(fl, floorNum, oldGlobalWidthTier = 1) {
    const fresh = createEmptyFloor(floorNum);
    if (!fl) return fresh;
    fresh.unlocked = Boolean(fl.unlocked) || floorNum === 1;

    if (Array.isArray(fl.slots)) {
      for (let i = 0; i < Math.min(D.MAX_SLOTS_PER_FLOOR, fl.slots.length); i++) {
        fresh.slots[i] = fl.slots[i] || null;
      }
    }
    if (Array.isArray(fl.cores)) {
      for (let c = 0; c < Math.min(D.MAX_WIDTH_TIER, fl.cores.length); c++) {
        fresh.cores[c] = {
          escalator: Boolean(fl.cores[c]?.escalator),
          lift: Boolean(fl.cores[c]?.lift),
        };
      }
    } else {
      fresh.cores[0] = { escalator: Boolean(fl.escalator), lift: Boolean(fl.lift) };
    }

    if (Array.isArray(fl.wings) && fl.wings.length === D.MAX_WIDTH_TIER) {
      fresh.wings = fl.wings.map(Boolean);
    } else if (fresh.unlocked) {
      // Migrasi dari save lama v1/v2:
      // - Lantai 1 mewarisi lebar lama
      // - Lantai >= 2 hanya mengaktifkan blok yang punya isi stand (minimal wing 0)
      if (floorNum === 1) {
        for (let w = 0; w < Math.min(D.MAX_WIDTH_TIER, oldGlobalWidthTier); w++) fresh.wings[w] = true;
      } else {
        fresh.wings = [false, false, false];
        let any = false;
        for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
          const hasStand = fresh.slots.slice(w * 4, w * 4 + 4).some(Boolean);
          if (hasStand) { fresh.wings[w] = true; any = true; }
        }
        if (!any) fresh.wings[0] = true;
      }
    }
    if (floorNum === 1) fresh.wings[0] = true;
    return fresh;
  }

  class TowerSimulation {
    constructor() {
      this.state = createDefaultState();
      this.visitors = [];
      this.cars = [];
      this.floatingTexts = [];
      this.particles = [];
      this.bonusCoins = [];
      this.onEvent = null;

      this.elevators = Array.from({ length: D.MAX_WIDTH_TIER }, (_, i) => ({
        coreIdx: i,
        yFloor: 1,
        targetFloor: null,
        direction: 0,
        doorOpen: 0,
        state: 'idle',
        timer: 0,
        passengers: [],
      }));

      this.parkingGate = 0;
      this.parkingGateTimer = 0;
      this.visitorSpawnTimer = 0.5;
      this.carSpawnTimer = 1.2;
      this.bonusCoinTimer = 15;
      this.saveTimer = 0;
      this.simTime = 0;
      this.nextEntityId = 1;

      this.stats = {};
      this.recomputeStats();
    }

    emit(type, payload) {
      if (this.onEvent) this.onEvent(type, payload);
    }

    getFloor(floorNum) {
      return this.state.floors[floorNum - 1] || null;
    }

    getMaxActiveWingIndex() {
      let maxW = 0;
      for (let f = 1; f <= this.state.maxBuiltFloor; f++) {
        const fl = this.getFloor(f);
        if (!fl || !fl.unlocked) continue;
        for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
          if (fl.wings[w] && w > maxW) maxW = w;
        }
      }
      return maxW;
    }

    getGeo() {
      const maxTier = this.getMaxActiveWingIndex() + 1;
      return LAYOUT.getGeometry(maxTier, this.state.parkingWidthLevel, this.state.parkingHeightLevel);
    }

    getFloorWingCount(floor) {
      if (!floor || !floor.unlocked) return 0;
      return floor.wings.filter(Boolean).length;
    }

    getFloorRukoCount(floor) {
      return this.getFloorWingCount(floor) * D.RUKO_PER_WING;
    }

    isWingActive(floorNum, wingIdx) {
      const fl = this.getFloor(floorNum);
      return Boolean(fl && fl.unlocked && fl.wings[wingIdx]);
    }

    isSlotUnlocked(floorNum, slotIdx) {
      return this.isWingActive(floorNum, getWingOfSlot(slotIdx));
    }

    areWingsConnected(floor, wA, wB) {
      if (!floor || !floor.unlocked) return false;
      const lo = Math.min(wA, wB);
      const hi = Math.max(wA, wB);
      for (let k = lo; k <= hi; k++) {
        if (!floor.wings[k]) return false;
      }
      return true;
    }

    // Daftar blok (0=Kanan, 1=Tengah, 2=Pojok Kiri) yang boleh dibangun di lantai `floorNum`
    getAvailableWingsForFloor(floorNum) {
      if (floorNum < 1 || floorNum > D.MAX_FLOORS) return [];
      const fl = this.getFloor(floorNum);
      if (!fl) return [];

      // Lantai 1: perluas ke kiri secara berurutan (0 -> 1 -> 2)
      if (floorNum === 1) {
        const res = [];
        for (let w = 1; w < D.MAX_WIDTH_TIER; w++) {
          if (!fl.wings[w] && fl.wings[w - 1]) res.push(w);
        }
        return res;
      }

      // Lantai >= 2: boleh bangun blok `w` jika belum ada DAN lantai di bawahnya memiliki blok `w`
      const below = this.getFloor(floorNum - 1);
      if (!below || !below.unlocked) return [];
      const res = [];
      for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
        if (!fl.wings[w] && below.wings[w]) res.push(w);
      }
      return res;
    }

    // Semua opsi ekspansi blok pada lantai yang sudah terbuka (untuk menu Lebarkan!)
    getAllFloorExpansionOptions() {
      const list = [];
      for (let f = 1; f <= this.state.maxBuiltFloor; f++) {
        const wings = this.getAvailableWingsForFloor(f);
        for (const w of wings) {
          list.push({
            floor: f,
            wingIdx: w,
            wingName: D.WING_NAMES[w],
            cost: D.getWingExpandCost(f, w),
          });
        }
      }
      return list;
    }

    getLiftConfig() {
      return D.LIFT_SPEED_LEVELS[Math.min(D.LIFT_SPEED_LEVELS.length - 1, this.state.liftSpeedLevel - 1)];
    }

    getHappinessMultiplier(h = this.state.happiness) {
      return 0.65 + (Math.max(0, Math.min(100, h)) / 100) * 0.8;
    }

    getFloorSynergy(floor) {
      if (!floor || !floor.unlocked) return { mult: 1, labels: [], happyBonus: 0, filled: 0 };
      let filled = 0;
      let fullWings = 0;
      const cats = {};
      let happyBonus = 0;

      for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
        if (!floor.wings[w]) continue;
        let wingFilled = 0;
        for (let r = 0; r < D.RUKO_PER_WING; r++) {
          const s = floor.slots[w * D.RUKO_PER_WING + r];
          if (!s) continue;
          filled++;
          wingFilled++;
          const def = D.STAND_MAP[s.standId];
          if (def) {
            cats[def.category] = (cats[def.category] || 0) + 1;
            happyBonus += def.happinessBonus * 0.35;
          }
        }
        if (wingFilled === D.RUKO_PER_WING) fullWings++;
      }

      let mult = 1;
      const labels = [];
      if (fullWings >= 1) {
        mult *= 1 + fullWings * 0.1;
        labels.push(`${fullWings} Blok Penuh +${fullWings * 10}%`);
      }
      if (Object.values(cats).some((c) => c >= 2)) {
        mult *= 1.1;
        labels.push('Kombo +10%');
      }
      return { mult, labels, happyBonus, filled };
    }

    recomputeStats() {
      const geo = this.getGeo();
      this.state.widthTier = geo.widthTier;

      let totalPassive = 0;
      let occupied = 0;
      let totalSlots = 0;
      let happyAuraSum = 0;
      let liftCount = 0;
      let escCount = 0;
      let totalCoreFloors = 0;
      const hMult = this.getHappinessMultiplier();

      for (let f = 1; f <= this.state.maxBuiltFloor; f++) {
        const floor = this.getFloor(f);
        if (!floor || !floor.unlocked) continue;
        const syn = this.getFloorSynergy(floor);
        happyAuraSum += syn.happyBonus;

        for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
          if (!floor.wings[w]) continue;
          totalCoreFloors++;
          totalSlots += D.RUKO_PER_WING;
          if (floor.cores[w]?.lift) liftCount++;
          if (floor.cores[w]?.escalator) escCount++;
          for (let r = 0; r < D.RUKO_PER_WING; r++) {
            const slot = floor.slots[w * D.RUKO_PER_WING + r];
            if (!slot) continue;
            occupied++;
            totalPassive += D.getStandBaseIncome(slot.standId, f, slot.level) * syn.mult * hMult;
          }
        }
      }

      const capacity = geo.parkBays * geo.parkDecks;
      const parked = this.cars.filter((c) => c.state === 'parked').length;
      const estParkingPerSec = capacity > 0 ? (geo.parkFee * Math.min(capacity, 2 + capacity * 0.25)) / 13 : 0;

      this.stats = {
        incomePerSec: totalPassive + (occupied > 0 ? estParkingPerSec : 0),
        passiveIncomePerSec: totalPassive,
        occupiedSlots: occupied,
        totalSlots,
        rukoPerFloor: this.getFloorRukoCount(this.getFloor(1)),
        maxRukoWidth: geo.rukoCount,
        happinessMult: hMult,
        happyAuraSum,
        visitorsCount: this.visitors.length,
        parkedCars: parked,
        parkingCapacity: capacity,
        parkingFee: geo.parkFee,
        parkingAutoCollect: geo.parkAutoCollect,
        activeLiftFloors: liftCount,
        activeEscalatorFloors: escCount,
        totalCoreFloors,
      };
    }

    addCash(amount, countAsEarned = true) {
      if (amount <= 0) return;
      this.state.cash += amount;
      if (countAsEarned) this.state.totalEarned += amount;
    }

    spendCash(amount) {
      if (this.state.cash < amount) return false;
      this.state.cash -= amount;
      return true;
    }

    // ---- Player Actions ----

    // Buka lantai baru `maxBuiltFloor + 1` HANYA 1 BLOK (4 ruko + 1 tangga) — bisa pilih wingIdx!
    unlockNextFloor(wingIdx = null) {
      const next = this.state.maxBuiltFloor + 1;
      if (next > D.MAX_FLOORS) return { ok: false, msg: 'Sudah mencapai lantai maksimal 150!' };

      const avail = this.getAvailableWingsForFloor(next);
      if (avail.length === 0) return { ok: false, msg: `Tidak ada blok penopang di Lantai ${next - 1}.` };

      const chosen = wingIdx !== null ? wingIdx : avail[0];
      if (!avail.includes(chosen)) {
        return { ok: false, msg: `Blok ${D.WING_NAMES[chosen]} belum ditopang oleh Lantai ${next - 1}!` };
      }

      const cost = D.getFloorUnlockCost(next);
      if (!this.spendCash(cost)) {
        global.BM_AUDIO?.error();
        return { ok: false, msg: `Butuh ${D.formatMoney(cost)} untuk membuka Lantai ${next} (Blok ${D.WING_NAMES[chosen]}).` };
      }

      const floor = this.getFloor(next);
      floor.unlocked = true;
      floor.wings = [false, false, false];
      floor.wings[chosen] = true; // HANYA 4 ruko (1 blok)!
      this.state.maxBuiltFloor = next;

      const geo = this.getGeo();
      const cx = geo.wingCenters[chosen];
      const fy = -next * LAYOUT.FLOOR_H + LAYOUT.FLOOR_H * 0.5;
      for (let i = 0; i < 28; i++) {
        this.particles.push({
          x: cx + (Math.random() - 0.5) * LAYOUT.WING_W,
          y: fy + (Math.random() - 0.5) * 40,
          vx: (Math.random() - 0.5) * 90,
          vy: -30 - Math.random() * 90,
          life: 0.9 + Math.random() * 0.6,
          maxLife: 1.5,
          size: 3 + Math.random() * 5,
          color: Math.random() > 0.4 ? '#fbbf24' : '#f8fafc',
        });
      }

      this.addFloatingText(cx, -next * LAYOUT.FLOOR_H + 10, `LT ${next} Blok ${D.WING_NAMES[chosen]}!`, '#f59e0b', 1.2);
      global.BM_AUDIO?.floorUnlock();

      const milestone = D.MILESTONES.find((m) => m.floor === next && !this.state.milestonesClaimed.includes(m.floor));
      if (milestone) {
        this.state.milestonesClaimed.push(milestone.floor);
        this.addCash(milestone.reward);
        this.emit('milestone', milestone);
      }

      if (next === D.MAX_FLOORS) {
        this.state.reached150 = true;
        global.BM_AUDIO?.victory();
        this.emit('victory', {});
      }

      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'unlockFloor', floor: next, wingIdx: chosen });
      return { ok: true, floor: next, wingIdx: chosen };
    }

    // Lebarkan 1 lantai tertentu dengan menambah 1 blok (+4 ruko + 1 Core Tangga)
    expandFloorWing(floorNum, wingIdx) {
      const fl = this.getFloor(floorNum);
      if (!fl || !fl.unlocked) return { ok: false, msg: `Lantai ${floorNum} belum dibuka!` };
      if (wingIdx < 0 || wingIdx >= D.MAX_WIDTH_TIER) return { ok: false, msg: 'Blok tidak valid.' };
      if (fl.wings[wingIdx]) return { ok: false, msg: `Blok ${D.WING_NAMES[wingIdx]} di LT ${floorNum} sudah terbuka.` };

      const avail = this.getAvailableWingsForFloor(floorNum);
      if (!avail.includes(wingIdx)) {
        return {
          ok: false,
          msg: floorNum === 1
            ? `Buka Blok ${D.WING_NAMES[wingIdx - 1]} di LT 1 terlebih dahulu!`
            : `Blok ${D.WING_NAMES[wingIdx]} di LT ${floorNum - 1} harus dibangun dulu sebagai penopang!`,
        };
      }

      const cost = D.getWingExpandCost(floorNum, wingIdx);
      if (!this.spendCash(cost)) {
        global.BM_AUDIO?.error();
        return { ok: false, msg: `Butuh ${D.formatMoney(cost)} untuk menambah Blok ${D.WING_NAMES[wingIdx]} di LT ${floorNum}.` };
      }

      fl.wings[wingIdx] = true;
      const geo = this.getGeo();
      const cx = geo.wingCenters[wingIdx];
      const cy = -floorNum * LAYOUT.FLOOR_H + LAYOUT.FLOOR_H * 0.5;
      this.spawnBurst(cx, cy, '#0ea5e9', 24);
      this.addFloatingText(cx, cy - 20, `＋ Blok ${D.WING_NAMES[wingIdx]} (4 Ruko + 1 Tangga)`, '#0284c7', 1.15);
      global.BM_AUDIO?.floorUnlock();

      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'expandWing', floor: floorNum, wingIdx });
      return { ok: true, floor: floorNum, wingIdx };
    }

    buildStand(floorNum, slotIndex, standId) {
      if (!this.isSlotUnlocked(floorNum, slotIndex)) {
        return { ok: false, msg: 'Blok ruko ini belum dibuka! Lebarkan lantai ini dulu.' };
      }
      const floor = this.getFloor(floorNum);
      const def = D.STAND_MAP[standId];
      if (!def) return { ok: false, msg: 'Stand tidak ditemukan.' };
      if (floorNum < def.minFloor) {
        return { ok: false, msg: `${def.name} baru tersedia mulai Lantai ${def.minFloor}.` };
      }

      const cost = D.getStandBuildCost(standId, floorNum);
      if (!this.spendCash(cost)) {
        global.BM_AUDIO?.error();
        return { ok: false, msg: `Uang kurang! Butuh ${D.formatMoney(cost)}.` };
      }

      floor.slots[slotIndex] = { standId, level: 1, builtAt: Date.now() };
      const geo = this.getGeo();
      const cx = geo.slotCenters[slotIndex];
      const cy = -floorNum * LAYOUT.FLOOR_H + LAYOUT.FLOOR_H * 0.5;
      this.spawnBurst(cx, cy, def.color, 16);
      this.addFloatingText(cx, cy - 20, `${def.icon} ${def.name}`, def.color, 1.05);
      global.BM_AUDIO?.build();

      this.state.happiness = Math.min(100, this.state.happiness + 1.5);
      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'buildStand', floor: floorNum, slot: slotIndex });
      return { ok: true };
    }

    upgradeStand(floorNum, slotIndex) {
      const floor = this.getFloor(floorNum);
      const slot = floor?.slots[slotIndex];
      if (!slot) return { ok: false, msg: 'Ruko masih kosong.' };
      if (slot.level >= D.MAX_STAND_LEVEL) return { ok: false, msg: 'Stand sudah level maksimal!' };

      const cost = D.getStandUpgradeCost(slot.standId, floorNum, slot.level);
      if (!this.spendCash(cost)) {
        global.BM_AUDIO?.error();
        return { ok: false, msg: `Uang kurang! Butuh ${D.formatMoney(cost)}.` };
      }

      slot.level++;
      const geo = this.getGeo();
      const def = D.STAND_MAP[slot.standId];
      const cx = geo.slotCenters[slotIndex];
      const cy = -floorNum * LAYOUT.FLOOR_H + LAYOUT.FLOOR_H * 0.5;
      this.spawnBurst(cx, cy, '#fbbf24', 18);
      this.addFloatingText(cx, cy - 24, `Lv.${slot.level} ${def.icon}!`, '#d97706', 1.15);
      global.BM_AUDIO?.upgrade();

      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'upgradeStand', floor: floorNum, slot: slotIndex });
      return { ok: true, level: slot.level };
    }

    demolishStand(floorNum, slotIndex) {
      const floor = this.getFloor(floorNum);
      const slot = floor?.slots[slotIndex];
      if (!slot) return { ok: false, msg: 'Ruko sudah kosong.' };
      const refund = Math.round(D.getStandBuildCost(slot.standId, floorNum) * 0.5);
      this.addCash(refund, false);
      floor.slots[slotIndex] = null;

      for (const v of this.visitors) {
        if (v.targetFloor === floorNum && v.targetSlot === slotIndex && v.state === 'activity') {
          v.state = 'leave_walk_to_transit';
          v.activityTimer = 0;
        }
      }

      const geo = this.getGeo();
      const cx = geo.slotCenters[slotIndex];
      const cy = -floorNum * LAYOUT.FLOOR_H + LAYOUT.FLOOR_H * 0.5;
      this.spawnBurst(cx, cy, '#94a3b8', 10);
      this.addFloatingText(cx, cy - 12, `+${D.formatMoney(refund)}`, '#10b981', 0.95);
      global.BM_AUDIO?.click();

      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'demolishStand', floor: floorNum, slot: slotIndex });
      return { ok: true, refund };
    }

    unlockEscalator(floorNum, coreIdx = 0) {
      const floor = this.getFloor(floorNum);
      if (!floor || !floor.unlocked || !floor.wings[coreIdx]) return { ok: false, msg: 'Blok lantai belum dibuka.' };
      if (floor.cores[coreIdx].escalator) return { ok: false, msg: 'Eskalator sudah aktif.' };
      const cost = D.getEscalatorCost(floorNum, coreIdx);
      if (!this.spendCash(cost)) {
        global.BM_AUDIO?.error();
        return { ok: false, msg: `Butuh ${D.formatMoney(cost)} untuk Eskalator.` };
      }
      floor.cores[coreIdx].escalator = true;
      this.state.happiness = Math.min(100, this.state.happiness + 3);
      const geo = this.getGeo();
      const cy = -floorNum * LAYOUT.FLOOR_H + 30;
      this.spawnBurst(geo.escalatorXs[coreIdx], cy, '#38bdf8', 16);
      this.addFloatingText(geo.escalatorXs[coreIdx], cy - 12, `Eskalator Aktif!`, '#0284c7', 1.05);
      global.BM_AUDIO?.upgrade();
      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'unlockEscalator', floor: floorNum, coreIdx });
      return { ok: true };
    }

    unlockLift(floorNum, coreIdx = 0) {
      const floor = this.getFloor(floorNum);
      if (!floor || !floor.unlocked || !floor.wings[coreIdx]) return { ok: false, msg: 'Blok lantai belum dibuka.' };
      if (floor.cores[coreIdx].lift) return { ok: false, msg: 'Lift sudah aktif.' };
      const cost = D.getLiftCost(floorNum, coreIdx);
      if (!this.spendCash(cost)) {
        global.BM_AUDIO?.error();
        return { ok: false, msg: `Butuh ${D.formatMoney(cost)} untuk Lift.` };
      }
      floor.cores[coreIdx].lift = true;
      this.state.happiness = Math.min(100, this.state.happiness + 5);
      const geo = this.getGeo();
      const cy = -floorNum * LAYOUT.FLOOR_H + 30;
      this.spawnBurst(geo.liftXs[coreIdx], cy, '#a855f7', 18);
      this.addFloatingText(geo.liftXs[coreIdx], cy - 12, `Lift Terhubung!`, '#7c3aed', 1.05);
      global.BM_AUDIO?.elevatorDing();
      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'unlockLift', floor: floorNum, coreIdx });
      return { ok: true };
    }

    upgradeLiftSpeed() {
      const nextIdx = this.state.liftSpeedLevel;
      if (nextIdx >= D.LIFT_SPEED_LEVELS.length) return { ok: false, msg: 'Kecepatan lift sudah maksimal!' };
      const nextCfg = D.LIFT_SPEED_LEVELS[nextIdx];
      if (!this.spendCash(nextCfg.cost)) {
        global.BM_AUDIO?.error();
        return { ok: false, msg: `Butuh ${D.formatMoney(nextCfg.cost)}.` };
      }
      this.state.liftSpeedLevel++;
      global.BM_AUDIO?.upgrade();
      this.emit('toast', { text: `Lift ditingkatkan ke ${nextCfg.label}!`, type: 'success' });
      this.save();
      this.emit('stateChanged', { reason: 'upgradeLiftSpeed' });
      return { ok: true };
    }

    upgradeParkingWidth() {
      const nextIdx = this.state.parkingWidthLevel;
      if (nextIdx >= D.PARKING_WIDTH_LEVELS.length) return { ok: false, msg: 'Lebar parkir sudah maksimal (10 slot/lantai)!' };
      const nextCfg = D.PARKING_WIDTH_LEVELS[nextIdx];
      if (!this.spendCash(nextCfg.cost)) {
        global.BM_AUDIO?.error();
        return { ok: false, msg: `Butuh ${D.formatMoney(nextCfg.cost)} untuk melebarkan parkir.` };
      }
      this.state.parkingWidthLevel++;
      this.repositionParkedCars();
      const geo = this.getGeo();
      this.spawnBurst(geo.parkX + geo.parkW * 0.5, -35, '#0ea5e9', 22);
      this.addFloatingText(geo.parkX + geo.parkW * 0.5, -62, `Parkir Dilebarkan! (${geo.parkBays} slot)`, '#0284c7', 1.15);
      global.BM_AUDIO?.upgrade();
      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'upgradeParking' });
      return { ok: true };
    }

    upgradeParkingHeight() {
      const nextIdx = this.state.parkingHeightLevel;
      if (nextIdx >= D.PARKING_HEIGHT_LEVELS.length) return { ok: false, msg: 'Tingkat parkir sudah maksimal (6 tingkat)!' };
      const nextCfg = D.PARKING_HEIGHT_LEVELS[nextIdx];
      if (!this.spendCash(nextCfg.cost)) {
        global.BM_AUDIO?.error();
        return { ok: false, msg: `Butuh ${D.formatMoney(nextCfg.cost)} untuk tambah tingkat parkir.` };
      }
      this.state.parkingHeightLevel++;
      const geo = this.getGeo();
      const cy = -geo.parkDecks * LAYOUT.PARK_DECK_H * 0.5;
      this.spawnBurst(geo.parkX + geo.parkW * 0.5, cy, '#fbbf24', 24);
      this.addFloatingText(geo.parkX + geo.parkW * 0.5, cy - 20, `${nextCfg.label}!`, '#d97706', 1.18);
      global.BM_AUDIO?.upgrade();
      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'upgradeParking' });
      return { ok: true };
    }

    collectParkingCash() {
      if (this.state.parkingCash <= 0) return 0;
      const amount = Math.round(this.state.parkingCash);
      this.state.parkingCash = 0;
      this.addCash(amount);
      const geo = this.getGeo();
      this.spawnBurst(geo.parkX + geo.parkW * 0.5, -36, '#10b981', 16);
      this.addFloatingText(geo.parkX + geo.parkW * 0.5, -66, `+${D.formatMoney(amount)}`, '#059669', 1.2);
      global.BM_AUDIO?.collectBurst();
      this.emit('stateChanged', { reason: 'collectParking' });
      return amount;
    }

    collectBonusCoin(coinId) {
      const idx = this.bonusCoins.findIndex((c) => c.id === coinId);
      if (idx === -1) return false;
      const coin = this.bonusCoins[idx];
      this.bonusCoins.splice(idx, 1);
      this.addCash(coin.value);
      this.spawnBurst(coin.x, coin.y, '#fbbf24', 20);
      this.addFloatingText(coin.x, coin.y - 16, `BONUS +${D.formatMoney(coin.value)}`, '#d97706', 1.25);
      global.BM_AUDIO?.collectBurst();
      this.emit('stateChanged', { reason: 'bonusCoin' });
      return true;
    }

    repositionParkedCars() {
      const geo = this.getGeo();
      for (const c of this.cars) {
        const pos = this.getParkingBayPosition(c.deck, c.bay, geo);
        c.targetX = pos.x;
        c.targetY = pos.y;
        if (c.state === 'parked') { c.x = pos.x; c.y = pos.y; }
      }
    }

    addFloatingText(x, y, text, color = '#10b981', scale = 1) {
      if (this.floatingTexts.length > 52) this.floatingTexts.shift();
      this.floatingTexts.push({ x, y, text, color, scale, life: 1.35, maxLife: 1.35, vy: -34 });
    }

    spawnBurst(x, y, color, count = 10) {
      for (let i = 0; i < count; i++) {
        if (this.particles.length > 180) break;
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 28 + Math.random() * 68;
        this.particles.push({
          x, y,
          vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd - 20,
          life: 0.45 + Math.random() * 0.4, maxLife: 0.85,
          size: 2.5 + Math.random() * 3.5, color,
        });
      }
    }

    update(rawDt) {
      const clampedDt = Math.min(0.05, Math.max(0, rawDt));
      const dt = clampedDt * this.state.speed;
      this.simTime += dt;

      if (this.state.autoDayCycle) {
        this.state.dayTime = (this.state.dayTime + clampedDt * 0.0055 * (this.state.speed > 1 ? 1.5 : 1)) % 1;
      }

      this.recomputeStats();
      if (this.stats.passiveIncomePerSec > 0) this.addCash(this.stats.passiveIncomePerSec * dt);

      let targetHappiness = 68 + Math.min(26, this.stats.happyAuraSum);
      const transitRatio = this.stats.totalCoreFloors > 0
        ? Math.max(this.stats.activeLiftFloors, this.stats.activeEscalatorFloors * 0.78) / this.stats.totalCoreFloors
        : 1;
      if (this.state.maxBuiltFloor >= 3) targetHappiness -= Math.max(0, (1 - transitRatio) * 18);
      targetHappiness += Math.min(10, (this.state.parkingHeightLevel + this.state.parkingWidthLevel - 2) * 1.4);
      targetHappiness = Math.max(25, Math.min(100, targetHappiness));
      this.state.happiness += (targetHappiness - this.state.happiness) * Math.min(1, dt * 0.14);

      this.updateVisitorSpawner(dt);
      this.updateCarSpawner(dt);
      this.updateBonusCoinSpawner(dt);
      this.updateElevators(dt);
      this.updateVisitors(dt);
      this.updateCars(dt);
      this.updateEffects(clampedDt);

      this.saveTimer += clampedDt;
      if (this.saveTimer >= 8) { this.saveTimer = 0; this.save(); }
    }

    getOccupiedStandTargets() {
      const targets = [];
      for (let f = 1; f <= this.state.maxBuiltFloor; f++) {
        const floor = this.getFloor(f);
        if (!floor || !floor.unlocked) continue;
        for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
          if (!floor.wings[w]) continue;
          for (let r = 0; r < D.RUKO_PER_WING; r++) {
            const s = w * D.RUKO_PER_WING + r;
            if (floor.slots[s]) {
              targets.push({ floor: f, slot: s, data: floor.slots[s], def: D.STAND_MAP[floor.slots[s].standId] });
            }
          }
        }
      }
      return targets;
    }

    updateVisitorSpawner(dt) {
      const targets = this.getOccupiedStandTargets();
      if (targets.length === 0) return;
      const maxVisitors = Math.min(120, 14 + targets.length * 2 + Math.floor(this.state.maxBuiltFloor * 0.6));
      if (this.visitors.length >= maxVisitors) return;

      this.visitorSpawnTimer -= dt;
      if (this.visitorSpawnTimer <= 0) {
        const happyFactor = 0.7 + (this.state.happiness / 100) * 0.8;
        this.visitorSpawnTimer = Math.max(0.2, (2.1 / (1 + targets.length * 0.16)) / happyFactor);
        const geo = this.getGeo();
        const fl1 = this.getFloor(1);
        const fl1Left = LAYOUT.RIGHT_X - this.getFloorWingCount(fl1) * LAYOUT.WING_W + 14;
        const target = targets[Math.floor(Math.random() * targets.length)];
        const startX = Math.random() > 0.4 ? geo.rightX - 10 : fl1Left;
        this.spawnVisitor(startX, target);
      }
    }

    spawnVisitor(startX, target) {
      this.visitors.push({
        id: this.nextEntityId++,
        x: startX,
        floor: 1,
        yFloor: 1,
        targetFloor: target.floor,
        targetSlot: target.slot,
        standId: target.data.standId,
        leaving: false,
        state: 'walk_to_transit',
        nextTransit: null,
        transitCore: 0,
        transitX: 0,
        transitTargetFloor: 1,
        activityTimer: 0,
        activityDuration: target.def.visitDuration,
        waitTimer: 0,
        mood: Math.max(40, Math.min(98, this.state.happiness + (Math.random() - 0.5) * 18)),
        moodFlash: 0,
        walkPhase: Math.random() * Math.PI * 2,
        shirt: D.VISITOR_SHIRTS[Math.floor(Math.random() * D.VISITOR_SHIRTS.length)],
        skin: D.VISITOR_SKINS[Math.floor(Math.random() * D.VISITOR_SKINS.length)],
        hair: D.VISITOR_HAIRS[Math.floor(Math.random() * D.VISITOR_HAIRS.length)],
        speed: 96 + Math.random() * 28,
      });
    }

    // Smart pathfinding across stepped/branched per-floor wings!
    chooseTransitPlan(v, destFloor, targetWing) {
      const geo = this.getGeo();
      const curFloor = this.getFloor(v.floor);
      const curWing = getWingOfX(v.x);

      // Step 1: If already on destFloor & horizontally connected -> walk straight there!
      if (v.floor === destFloor && this.areWingsConnected(curFloor, curWing, targetWing)) {
        return null;
      }

      // Step 2: Move vertically ONLY through cores that exist on BOTH current floor and next floor
      const dir = destFloor > v.floor ? 1 : -1;
      const onSameLevelGap = v.floor === destFloor && !this.areWingsConnected(curFloor, curWing, targetWing);
      const stepDir = onSameLevelGap ? -1 : dir;
      const nextFloorNum = v.floor + stepDir;
      const nextFloor = this.getFloor(nextFloorNum);

      // Pick best reachable core on current floor that connects to nextFloor!
      const candidateCores = [];
      for (let c = 0; c < D.MAX_WIDTH_TIER; c++) {
        if (!curFloor?.wings[c]) continue;
        if (!this.areWingsConnected(curFloor, curWing, c)) continue;
        if (!nextFloor?.wings[c]) continue;
        candidateCores.push(c);
      }

      // On Floor 1 going upward to Wing 1/2: prioritize targetWing's core directly!
      let bestCore = candidateCores[0];
      if (candidateCores.length > 0) {
        if (candidateCores.includes(targetWing)) {
          bestCore = targetWing;
        } else {
          let bestDist = Infinity;
          for (const c of candidateCores) {
            const d = Math.abs(geo.coreCenters[c] - geo.wingCenters[targetWing]);
            if (d < bestDist) { bestDist = d; bestCore = c; }
          }
        }
      } else {
        bestCore = curFloor?.wings[curWing] ? curWing : 0;
      }

      // Check if Lift connects straight from v.floor to destFloor inside bestCore
      const targetFloorObj = this.getFloor(destFloor);
      if (
        !onSameLevelGap &&
        curFloor?.cores[bestCore]?.lift &&
        targetFloorObj?.wings[bestCore] &&
        targetFloorObj?.cores[bestCore]?.lift
      ) {
        return { mode: 'lift', coreIdx: bestCore, x: geo.liftXs[bestCore], toFloor: destFloor };
      }

      // Else escalator for 1 floor step
      const checkFloor = this.getFloor(stepDir === 1 ? nextFloorNum : v.floor);
      if (checkFloor?.cores[bestCore]?.escalator) {
        return { mode: 'escalator', coreIdx: bestCore, x: geo.escalatorXs[bestCore], toFloor: nextFloorNum };
      }

      return { mode: 'stairs', coreIdx: bestCore, x: geo.stairsXs[bestCore], toFloor: nextFloorNum };
    }

    updateElevators(dt) {
      const cfg = this.getLiftConfig();
      const geo = this.getGeo();

      for (let c = 0; c < D.MAX_WIDTH_TIER; c++) {
        const el = this.elevators[c];
        const requestedFloors = new Set();
        for (const v of this.visitors) {
          if (v.transitCore !== c) continue;
          if (v.state === 'wait_lift') requestedFloors.add(v.floor);
          if (v.state === 'ride_lift') requestedFloors.add(v.transitTargetFloor);
        }

        if (el.state === 'idle') {
          el.doorOpen = Math.max(0, el.doorOpen - dt * 3);
          if (requestedFloors.size > 0) {
            let best = null; let bestDist = Infinity;
            for (const f of requestedFloors) {
              const d = Math.abs(f - el.yFloor);
              if (d < bestDist) { bestDist = d; best = f; }
            }
            el.targetFloor = best;
            if (bestDist < 0.08) { el.yFloor = best; el.state = 'doors_opening'; }
            else { el.direction = best > el.yFloor ? 1 : -1; el.state = 'moving'; }
          }
          continue;
        }

        if (el.state === 'moving') {
          const diff = el.targetFloor - el.yFloor;
          const step = cfg.speed * dt;
          if (Math.abs(diff) <= step) {
            el.yFloor = el.targetFloor; el.state = 'doors_opening';
            global.BM_AUDIO?.elevatorDing();
          } else {
            el.yFloor += Math.sign(diff) * step;
            const passing = Math.round(el.yFloor);
            if (Math.abs(el.yFloor - passing) < 0.08 && requestedFloors.has(passing) && passing !== el.targetFloor) {
              const hasDrop = this.visitors.some((v) => v.transitCore === c && v.state === 'ride_lift' && v.transitTargetFloor === passing);
              const hasPick = el.passengers.length < cfg.capacity && this.visitors.some((v) => v.transitCore === c && v.state === 'wait_lift' && v.floor === passing);
              if (hasDrop || hasPick) {
                el.yFloor = passing; el.targetFloor = passing; el.state = 'doors_opening';
                global.BM_AUDIO?.elevatorDing();
              }
            }
          }
          continue;
        }

        if (el.state === 'doors_opening') {
          el.doorOpen = Math.min(1, el.doorOpen + dt * 3.5);
          if (el.doorOpen >= 1) {
            const fNow = Math.round(el.yFloor);
            for (const v of this.visitors) {
              if (v.transitCore === c && v.state === 'ride_lift' && v.transitTargetFloor === fNow) {
                v.floor = fNow; v.yFloor = fNow; v.x = geo.liftXs[c];
                el.passengers = el.passengers.filter((id) => id !== v.id);
                v.mood = Math.min(100, v.mood + 6); v.moodFlash = 1.6;
                if (v.leaving) { v.state = 'leave_street'; v.destX = geo.rightX + 18; }
                else v.state = 'walk_to_transit';
              }
            }
            for (const v of this.visitors) {
              if (el.passengers.length >= cfg.capacity) break;
              if (v.transitCore === c && v.state === 'wait_lift' && v.floor === fNow) {
                v.state = 'ride_lift'; el.passengers.push(v.id);
              }
            }
            el.state = 'loading'; el.timer = 0.45;
          }
          continue;
        }

        if (el.state === 'loading') { el.timer -= dt; if (el.timer <= 0) el.state = 'doors_closing'; continue; }
        if (el.state === 'doors_closing') {
          el.doorOpen = Math.max(0, el.doorOpen - dt * 3.5);
          if (el.doorOpen <= 0) { el.state = 'idle'; el.targetFloor = null; }
        }
      }
    }

    updateVisitors(dt) {
      const geo = this.getGeo();
      const toRemove = new Set();

      for (const v of this.visitors) {
        if (v.moodFlash > 0) v.moodFlash -= dt;

        if (v.state === 'walk_to_transit') {
          const destFloor = v.leaving ? 1 : v.targetFloor;
          const targetWing = v.leaving ? 0 : getWingOfSlot(v.targetSlot);
          const plan = this.chooseTransitPlan(v, destFloor, targetWing);

          if (!plan) {
            if (v.leaving) {
              v.state = 'leave_street';
              const fl1Left = LAYOUT.RIGHT_X - this.getFloorWingCount(this.getFloor(1)) * LAYOUT.WING_W - 18;
              v.destX = Math.random() > 0.35 ? geo.rightX + 18 : fl1Left;
            } else {
              v.state = 'walk_to_slot';
            }
            continue;
          }

          if (!v.nextTransit) {
            v.nextTransit = plan.mode;
            v.transitCore = plan.coreIdx;
            v.transitX = plan.x;
            v.transitTargetFloor = plan.toFloor;
          }
          const dx = v.transitX - v.x;
          const step = v.speed * dt;
          v.walkPhase += dt * 11;
          if (Math.abs(dx) <= step) {
            v.x = v.transitX;
            v.state = v.nextTransit === 'lift' ? 'wait_lift' : (v.nextTransit === 'escalator' ? 'ride_escalator' : 'climb_stairs');
            if (v.state === 'wait_lift') v.waitTimer = 0;
            v.nextTransit = null;
          } else {
            v.x += Math.sign(dx) * step;
          }
        } else if (v.state === 'wait_lift') {
          v.waitTimer += dt;
          if (v.waitTimer > 7) { v.mood = Math.max(20, v.mood - dt * 1.8); v.moodFlash = 0.8; }
          if (v.waitTimer > 20) {
            v.state = 'walk_to_transit';
            v.nextTransit = 'stairs';
            v.transitX = geo.stairsXs[v.transitCore] || geo.stairsXs[0];
            v.transitTargetFloor = v.floor + (v.leaving ? -1 : (v.targetFloor > v.floor ? 1 : -1));
          }
        } else if (v.state === 'ride_lift') {
          const el = this.elevators[v.transitCore] || this.elevators[0];
          v.yFloor = el.yFloor;
          v.x = geo.liftXs[v.transitCore] || geo.liftXs[0];
        } else if (v.state === 'ride_escalator') {
          const dir = v.transitTargetFloor > v.yFloor ? 1 : -1;
          const escSpeed = 1.45 * dt;
          if (Math.abs(v.transitTargetFloor - v.yFloor) <= escSpeed) {
            v.yFloor = v.transitTargetFloor; v.floor = v.transitTargetFloor;
            v.mood = Math.min(100, v.mood + 1.2);
            v.state = 'walk_to_transit';
          } else v.yFloor += dir * escSpeed;
        } else if (v.state === 'climb_stairs') {
          const dir = v.transitTargetFloor > v.yFloor ? 1 : -1;
          const stairSpeed = 0.58 * dt;
          v.walkPhase += dt * 10;
          if (Math.abs(v.transitTargetFloor - v.yFloor) <= stairSpeed) {
            v.yFloor = v.transitTargetFloor; v.floor = v.transitTargetFloor;
            if (dir === 1 && v.floor >= 2) { v.mood = Math.max(22, v.mood - 4.2); v.moodFlash = 2.0; }
            v.state = 'walk_to_transit';
          } else v.yFloor += dir * stairSpeed;
        } else if (v.state === 'walk_to_slot') {
          const slotCenter = geo.slotCenters[v.targetSlot] ?? geo.slotCenters[0];
          const jitter = ((v.id * 37) % 58) - 29;
          const destX = slotCenter + jitter;
          const dx = destX - v.x;
          const step = v.speed * dt;
          v.walkPhase += dt * 11;
          if (Math.abs(dx) <= step) {
            v.x = destX; v.state = 'activity'; v.activityTimer = v.activityDuration;
          } else v.x += Math.sign(dx) * step;
        } else if (v.state === 'activity') {
          v.activityTimer -= dt;
          v.walkPhase += dt * 6;
          if (v.activityTimer <= 0) {
            const floor = this.getFloor(v.floor);
            const slot = floor?.slots[v.targetSlot];
            if (slot) {
              const def = D.STAND_MAP[slot.standId];
              const syn = this.getFloorSynergy(floor);
              const pay = Math.round(D.getStandVisitPay(slot.standId, v.floor, slot.level) * syn.mult * this.getHappinessMultiplier(v.mood));
              this.addCash(pay);
              this.state.totalVisitorsServed++;
              v.mood = Math.min(100, v.mood + def.happinessBonus);
              v.moodFlash = 1.6;
              this.state.happiness += (v.mood - this.state.happiness) * 0.025;
              if (this.floatingTexts.length < 34 && Math.random() < 0.72) {
                this.addFloatingText(v.x, -v.floor * LAYOUT.FLOOR_H + 34, `+${D.formatMoney(pay)}`, '#059669', 0.85);
              }
            }
            v.leaving = true;
            v.state = 'walk_to_transit';
          }
        } else if (v.state === 'leave_street') {
          const dx = v.destX - v.x;
          const step = v.speed * 1.1 * dt;
          v.walkPhase += dt * 12;
          if (Math.abs(dx) <= step) toRemove.add(v.id);
          else v.x += Math.sign(dx) * step;
        }
      }

      if (toRemove.size > 0) {
        this.visitors = this.visitors.filter((v) => !toRemove.has(v.id));
        for (const el of this.elevators) el.passengers = el.passengers.filter((id) => !toRemove.has(id));
      }
    }

    getParkingBayPosition(deck, bay, geo) {
      const usableW = geo.parkW - 44;
      const bayW = usableW / geo.parkBays;
      return { x: geo.parkX + 22 + bay * bayW + bayW * 0.5, y: -deck * LAYOUT.PARK_DECK_H - 18 };
    }

    findFreeParkingBay(geo) {
      const used = new Set(this.cars.map((c) => `${c.deck}_${c.bay}`));
      const free = [];
      for (let d = 0; d < geo.parkDecks; d++) {
        for (let b = 0; b < geo.parkBays; b++) {
          if (!used.has(`${d}_${b}`)) free.push({ deck: d, bay: b });
        }
      }
      return free.length === 0 ? null : free[Math.floor(Math.random() * free.length)];
    }

    updateCarSpawner(dt) {
      if (this.parkingGateTimer > 0) {
        this.parkingGateTimer -= dt;
        this.parkingGate = Math.min(1, this.parkingGate + dt * 4.5);
      } else {
        this.parkingGate = Math.max(0, this.parkingGate - dt * 3.5);
      }

      this.carSpawnTimer -= dt;
      if (this.carSpawnTimer <= 0) {
        const geo = this.getGeo();
        const slot = this.findFreeParkingBay(geo);
        this.carSpawnTimer = Math.max(0.7, 3.8 - (this.state.parkingWidthLevel + this.state.parkingHeightLevel) * 0.3);
        if (slot) {
          const isVip = Math.random() < 0.08;
          const color = isVip ? '#eab308' : D.CAR_COLORS[Math.floor(Math.random() * D.CAR_COLORS.length)];
          const pos = this.getParkingBayPosition(slot.deck, slot.bay, geo);
          this.cars.push({
            id: this.nextEntityId++, deck: slot.deck, bay: slot.bay,
            targetX: pos.x, targetY: pos.y, x: geo.parkX + geo.parkW + 120, y: -16,
            color, isVip, style: isVip ? 'limo' : (Math.random() > 0.5 ? 'sedan' : 'suv'),
            state: 'entering', parkTimer: 6.0 + Math.random() * 6.5, facing: -1,
          });
        }
      }
    }

    updateCars(dt) {
      const geo = this.getGeo();
      const removeIds = new Set();
      for (const c of this.cars) {
        if (c.state === 'entering') {
          if (Math.abs(c.x - (geo.parkX + geo.parkW - 10)) < 48) this.parkingGateTimer = 0.85;
          if (c.x - 120 * dt <= c.targetX) {
            c.x = c.targetX; c.y = c.targetY; c.state = 'parked'; c.facing = 1;
            const targets = this.getOccupiedStandTargets();
            if (targets.length > 0 && this.visitors.length < 120) {
              this.spawnVisitor(geo.rightX - 10, targets[Math.floor(Math.random() * targets.length)]);
            }
          } else {
            c.x -= 120 * dt;
            if (c.x < geo.parkX + geo.parkW - 20) c.y += (c.targetY - c.y) * Math.min(1, dt * 4);
          }
        } else if (c.state === 'parked') {
          c.parkTimer -= dt;
          if (c.parkTimer <= 0) {
            c.state = 'exiting'; c.facing = 1;
            const fee = Math.round(geo.parkFee * (c.isVip ? 4 : 1) * this.getHappinessMultiplier());
            this.state.totalCarsServed++;
            if (geo.parkAutoCollect) {
              this.addCash(fee);
              this.addFloatingText(c.x, c.y - 26, `+${D.formatMoney(fee)}`, c.isVip ? '#d97706' : '#059669', c.isVip ? 1.08 : 0.85);
            } else {
              this.state.parkingCash += fee;
              this.addFloatingText(c.x, c.y - 26, `Parkir +${D.formatMoney(fee)}`, c.isVip ? '#d97706' : '#0284c7', 0.86);
            }
            if (c.isVip) this.spawnBurst(c.x, c.y - 10, '#fbbf24', 10);
          }
        } else if (c.state === 'exiting') {
          c.x += 135 * dt; c.y += (-16 - c.y) * Math.min(1, dt * 4);
          if (Math.abs(c.x - (geo.parkX + geo.parkW - 12)) < 50) this.parkingGateTimer = 0.85;
          if (c.x > geo.parkX + geo.parkW + 140) removeIds.add(c.id);
        }
      }
      if (removeIds.size > 0) this.cars = this.cars.filter((c) => !removeIds.has(c.id));
    }

    updateBonusCoinSpawner(dt) {
      if (this.bonusCoins.length >= 2) return;
      this.bonusCoinTimer -= dt;
      if (this.bonusCoinTimer <= 0) {
        this.bonusCoinTimer = 18 + Math.random() * 14;
        const geo = this.getGeo();
        const targets = this.getOccupiedStandTargets();
        const floor = targets.length > 0 ? targets[Math.floor(Math.random() * targets.length)].floor : 1;
        const slot = targets.length > 0 ? targets[Math.floor(Math.random() * targets.length)].slot : 0;
        const value = Math.max(1200, Math.round(this.stats.incomePerSec * 10 + D.getFloorUnlockCost(this.state.maxBuiltFloor) * 0.08));
        this.bonusCoins.push({
          id: this.nextEntityId++, x: geo.slotCenters[slot] ?? geo.slotCenters[0],
          y: -floor * LAYOUT.FLOOR_H + 38, value, life: 16, bob: Math.random() * Math.PI * 2,
        });
      }
    }

    updateEffects(dt) {
      for (const ft of this.floatingTexts) { ft.life -= dt; ft.y += ft.vy * dt; }
      this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);
      for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 180 * dt; }
      this.particles = this.particles.filter((p) => p.life > 0);
      for (const c of this.bonusCoins) { c.life -= dt; c.bob += dt * 4.5; }
      this.bonusCoins = this.bonusCoins.filter((c) => c.life > 0);
    }

    exportSaveSummary() {
      return { incomePerSec: this.stats.incomePerSec, occupiedSlots: this.stats.occupiedSlots };
    }

    applyLoadedState(parsed) {
      const fresh = createDefaultState();
      this.state = Object.assign(fresh, parsed);
      const oldWidthTier = Math.max(1, Math.min(D.MAX_WIDTH_TIER, Number(parsed.widthTier) || 1));

      if (!parsed.parkingWidthLevel && !parsed.parkingHeightLevel && parsed.parkingLevel) {
        const lv = Number(parsed.parkingLevel) || 1;
        this.state.parkingWidthLevel = Math.min(4, Math.max(1, Math.ceil(lv / 2)));
        this.state.parkingHeightLevel = Math.min(6, Math.max(1, Math.ceil(lv * 0.75)));
      }

      const migrated = [];
      for (let f = 1; f <= D.MAX_FLOORS; f++) {
        migrated.push(migrateFloor(parsed.floors?.[f - 1], f, oldWidthTier));
      }
      this.state.floors = migrated;
      this.recomputeStats();
    }

    save() {
      try {
        this.state.lastSaveTime = Date.now();
        localStorage.setItem(D.SAVE_KEY, JSON.stringify(this.state));
        global.BM_AUTH?.scheduleCloudSave(this.state, this.exportSaveSummary());
      } catch (e) {}
    }

    load() {
      try {
        const raw = localStorage.getItem(D.SAVE_KEY) || localStorage.getItem(D.OLD_SAVE_KEY);
        if (!raw) return { loaded: false, offlineEarned: 0, offlineSeconds: 0 };
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.floors)) return { loaded: false, offlineEarned: 0, offlineSeconds: 0 };
        this.applyLoadedState(parsed);
        const elapsedSec = Math.min(7200, Math.max(0, (Date.now() - (parsed.lastSaveTime || Date.now())) / 1000));
        let offlineEarned = 0;
        if (elapsedSec >= 20 && this.stats.passiveIncomePerSec > 0) {
          offlineEarned = Math.round(this.stats.passiveIncomePerSec * elapsedSec * 0.45);
          this.addCash(offlineEarned);
        }
        return { loaded: true, offlineEarned, offlineSeconds: Math.floor(elapsedSec) };
      } catch (e) {
        return { loaded: false, offlineEarned: 0, offlineSeconds: 0 };
      }
    }

    reset() {
      localStorage.removeItem(D.SAVE_KEY);
      localStorage.removeItem(D.OLD_SAVE_KEY);
      this.state = createDefaultState();
      this.visitors = []; this.cars = []; this.floatingTexts = []; this.particles = []; this.bonusCoins = [];
      for (const el of this.elevators) {
        el.yFloor = 1; el.targetFloor = null; el.doorOpen = 0; el.state = 'idle'; el.passengers = [];
      }
      this.recomputeStats();
      this.save();
      this.emit('stateChanged', { reason: 'reset' });
    }
  }

  global.BM_LAYOUT = LAYOUT;
  global.TowerSimulation = TowerSimulation;
})(window);
