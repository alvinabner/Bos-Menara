/* ==========================================================================
   BOS MENARA — UI Controller (Tower Width, Parking Width/Decks,
   Google Login, Nama Menara Onboarding, UID, Add Friend & Progress Viewer)
   ========================================================================== */

(function (global) {
  'use strict';

  const D = global.BM_DATA;
  const L = global.BM_LAYOUT;

  class UIController {
    constructor(sim, renderer) {
      this.sim = sim;
      this.renderer = renderer;
      this.activeModal = null;
      this.standCategory = 'Semua';
      this.friendsTab = 'list';

      this.el = {
        brandProfile: document.getElementById('btn-brand-profile'),
        towerName: document.getElementById('hud-tower-name'),
        uid: document.getElementById('hud-uid'),
        cash: document.getElementById('hud-cash'),
        income: document.getElementById('hud-income'),
        happy: document.getElementById('hud-happy'),
        happyEmoji: document.getElementById('hud-happy-emoji'),
        happyBar: document.getElementById('hud-happy-bar'),
        floor: document.getElementById('hud-floor'),
        visitors: document.getElementById('hud-visitors'),
        btnFriends: document.getElementById('btn-friends'),
        btnAccount: document.getElementById('btn-account'),
        btnSpeed: document.getElementById('btn-speed'),
        btnDay: document.getElementById('btn-day'),
        btnSound: document.getElementById('btn-sound'),
        btnStats: document.getElementById('btn-stats'),
        floorSlider: document.getElementById('floor-slider'),
        railMaxLbl: document.getElementById('rail-max-lbl'),
        btnTopFloor: document.getElementById('btn-top-floor'),
        btnGroundFloor: document.getElementById('btn-ground-floor'),
        btnZoomIn: document.getElementById('btn-zoom-in'),
        btnZoomOut: document.getElementById('btn-zoom-out'),
        btnUnlockFloor: document.getElementById('btn-unlock-floor'),
        unlockFloorTitle: document.getElementById('unlock-floor-title'),
        unlockFloorCost: document.getElementById('unlock-floor-cost'),
        btnUpgradeWidth: document.getElementById('btn-upgrade-width'),
        dockWidthTitle: document.getElementById('dock-width-title'),
        dockWidthSub: document.getElementById('dock-width-sub'),
        btnOpenParking: document.getElementById('btn-open-parking'),
        dockParkLv: document.getElementById('dock-park-lv'),
        dockParkSub: document.getElementById('dock-park-sub'),
        parkingBadge: document.getElementById('parking-badge'),
        btnOpenTransit: document.getElementById('btn-open-transit'),
        dockTransitSub: document.getElementById('dock-transit-sub'),
        toastContainer: document.getElementById('toast-container'),
        modalBackdrop: document.getElementById('modal-backdrop'),
        modalTitle: document.getElementById('modal-title'),
        modalSubtitle: document.getElementById('modal-subtitle'),
        modalBody: document.getElementById('modal-body'),
        modalClose: document.getElementById('modal-close'),
        onboardingOverlay: document.getElementById('onboarding-overlay'),
        onboardUidChip: document.getElementById('onboard-uid-chip'),
        onboardDesc: document.getElementById('onboard-desc'),
        onboardingForm: document.getElementById('onboarding-form'),
        inputTowerName: document.getElementById('input-tower-name'),
        onboardError: document.getElementById('onboard-error'),
        victoryOverlay: document.getElementById('victory-overlay'),
        victoryStats: document.getElementById('victory-stats'),
        btnVictoryClose: document.getElementById('btn-victory-close'),
        canvas: document.getElementById('game-canvas'),
      };

      this.bindEvents();
      this.bindCanvasGestures();
      this.sim.onEvent = (type, payload) => this.handleSimEvent(type, payload);
      if (global.BM_AUTH) {
        global.BM_AUTH.onChange = () => this.updateHUD();
      }
      this.updateHUD();
    }

    bindEvents() {
      this.el.modalClose.addEventListener('click', () => this.closeModal());
      this.el.modalBackdrop.addEventListener('click', (e) => {
        if (e.target === this.el.modalBackdrop) this.closeModal();
      });
      this.el.btnVictoryClose.addEventListener('click', () => this.el.victoryOverlay.classList.add('hidden'));

      this.el.brandProfile.addEventListener('click', () => { global.BM_AUDIO?.click(); this.openAccountModal(); });
      this.el.btnAccount.addEventListener('click', () => { global.BM_AUDIO?.click(); this.openAccountModal(); });
      this.el.btnFriends.addEventListener('click', () => { global.BM_AUDIO?.click(); this.openFriendsModal(); });

      this.el.onboardingForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        this.el.onboardError.classList.add('hidden');
        try {
          const name = await global.BM_AUTH.setTowerName(this.el.inputTowerName.value);
          this.el.onboardingOverlay.classList.add('hidden');
          global.BM_AUDIO?.floorUnlock();
          this.toast(`🏢 "${name}" resmi berdiri! Bagikan UID kamu ke teman.`, 'milestone', 4500);
          this.sim.save();
          this.updateHUD();
        } catch (err) {
          this.el.onboardError.textContent = err.message;
          this.el.onboardError.classList.remove('hidden');
        }
      });

      this.el.btnSpeed.addEventListener('click', () => {
        const speeds = [1, 2, 4];
        const next = speeds[(speeds.indexOf(this.sim.state.speed) + 1) % speeds.length];
        this.sim.state.speed = next;
        this.el.btnSpeed.textContent = `${next}x`;
        this.el.btnSpeed.classList.toggle('active', next > 1);
        global.BM_AUDIO?.click();
        this.toast(`Kecepatan simulasi: ${next}x`);
      });

      this.el.btnDay.addEventListener('click', () => {
        if (this.sim.state.autoDayCycle) {
          this.sim.state.autoDayCycle = false;
          this.sim.state.dayTime = 0.02;
          this.el.btnDay.textContent = '🌙';
          this.toast('Mode Malam aktif');
        } else if (this.sim.state.dayTime < 0.2) {
          this.sim.state.dayTime = 0.5;
          this.el.btnDay.textContent = '🌞';
          this.toast('Mode Siang Cerah aktif');
        } else {
          this.sim.state.autoDayCycle = true;
          this.el.btnDay.textContent = '☀️';
          this.toast('Siklus Siang/Malam otomatis aktif');
        }
        global.BM_AUDIO?.click();
      });

      this.el.btnSound.addEventListener('click', () => {
        const muted = global.BM_AUDIO?.toggleMute();
        this.el.btnSound.textContent = muted ? '🔇' : '🔊';
      });

      this.el.btnStats.addEventListener('click', () => { global.BM_AUDIO?.click(); this.openStatsModal(); });

      this.el.btnUnlockFloor.addEventListener('click', () => this.triggerUnlockNextFloor());

      this.el.btnUpgradeWidth.addEventListener('click', () => {
        global.BM_AUDIO?.click();
        this.openExpandFloorModal();
      });

      this.el.btnOpenParking.addEventListener('click', () => {
        global.BM_AUDIO?.click();
        this.renderer.focusParking();
        this.openParkingModal();
      });

      this.el.btnOpenTransit.addEventListener('click', () => {
        global.BM_AUDIO?.click();
        const viewF = Math.max(1, Math.min(this.sim.state.maxBuiltFloor, Math.round(-this.renderer.cam.targetY / L.FLOOR_H) + 1));
        this.openTransitModal(viewF);
      });

      this.el.floorSlider.addEventListener('input', () => this.renderer.focusFloor(Number(this.el.floorSlider.value)));
      this.el.btnTopFloor.addEventListener('click', () => { global.BM_AUDIO?.click(); this.renderer.focusFloor(this.sim.state.maxBuiltFloor); });
      this.el.btnGroundFloor.addEventListener('click', () => { global.BM_AUDIO?.click(); this.renderer.focusFloor(1); });
      this.el.btnZoomIn.addEventListener('click', () => this.renderer.zoomBy(0.15));
      this.el.btnZoomOut.addEventListener('click', () => this.renderer.zoomBy(-0.15));

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !this.el.modalBackdrop.classList.contains('hidden')) this.closeModal();
      });
    }

    bindCanvasGestures() {
      const canvas = this.el.canvas;
      let dragging = false;
      let movedDist = 0;
      let lastX = 0;
      let lastY = 0;
      const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      };

      canvas.addEventListener('pointerdown', (e) => {
        global.BM_AUDIO?.unlock();
        dragging = true; movedDist = 0; lastX = e.clientX; lastY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', (e) => {
        const p = getPos(e);
        if (dragging) {
          const dx = e.clientX - lastX; const dy = e.clientY - lastY;
          movedDist += Math.hypot(dx, dy);
          this.renderer.panBy(dx, dy);
          lastX = e.clientX; lastY = e.clientY;
        } else {
          const hit = this.renderer.hitTest(p.x, p.y);
          this.renderer.hoverTarget = hit;
          canvas.style.cursor = hit ? 'pointer' : 'grab';
        }
      });
      canvas.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        dragging = false;
        canvas.releasePointerCapture(e.pointerId);
        if (movedDist < 8) {
          const p = getPos(e);
          this.handleCanvasClick(p.x, p.y);
        }
      });
      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) this.renderer.zoomBy(e.deltaY > 0 ? -0.09 : 0.09);
        else this.renderer.panBy(-e.deltaX * 0.85, -e.deltaY * 0.85);
      }, { passive: false });
    }

    handleCanvasClick(sx, sy) {
      const hit = this.renderer.hitTest(sx, sy);
      if (!hit) return;

      if (hit.type === 'bonusCoin') { this.sim.collectBonusCoin(hit.id); return; }
      if (hit.type === 'unlockFloor') {
        this.triggerUnlockNextFloor();
        return;
      }
      if (hit.type === 'expandWing') {
        const res = this.sim.expandFloorWing(hit.floor, hit.wingIdx);
        if (res.ok) {
          this.toast(`↔️ LT ${hit.floor} ditambah Blok ${D.WING_NAMES[hit.wingIdx]} (4 Ruko + 1 Tangga)!`, 'milestone', 3800);
        } else this.toast(res.msg, 'error');
        return;
      }
      if (hit.type === 'parkingCollect') {
        const got = this.sim.collectParkingCash();
        if (got > 0) this.toast(`💰 Ambil parkir ${D.formatMoney(got)}!`, 'success');
        return;
      }
      if (hit.type === 'parking') {
        if (this.sim.state.parkingCash >= 1) {
          const got = this.sim.collectParkingCash();
          if (got > 0) this.toast(`💰 Ambil parkir ${D.formatMoney(got)}!`, 'success');
        } else this.openParkingModal();
        return;
      }
      if (hit.type === 'escalator') {
        const floor = this.sim.getFloor(hit.floor);
        if (floor && !floor.cores[hit.coreIdx]?.escalator) {
          const res = this.sim.unlockEscalator(hit.floor, hit.coreIdx);
          if (res.ok) this.toast(`Eskalator LT ${hit.floor} (Tangga ${hit.coreIdx + 1}) aktif!`, 'success');
          else this.toast(res.msg, 'error');
        } else this.openTransitModal(hit.floor);
        return;
      }
      if (hit.type === 'lift') {
        const floor = this.sim.getFloor(hit.floor);
        if (floor && !floor.cores[hit.coreIdx]?.lift) {
          const res = this.sim.unlockLift(hit.floor, hit.coreIdx);
          if (res.ok) this.toast(`Lift LT ${hit.floor} (Tangga ${hit.coreIdx + 1}) terhubung!`, 'success');
          else this.toast(res.msg, 'error');
        } else this.openTransitModal(hit.floor);
        return;
      }
      if (hit.type === 'slot') {
        global.BM_AUDIO?.click();
        const floor = this.sim.getFloor(hit.floor);
        if (!floor) return;
        if (floor.slots[hit.slot]) this.openManageStandModal(hit.floor, hit.slot);
        else this.openBuildStandModal(hit.floor, hit.slot);
      }
    }

    handleSimEvent(type, payload) {
      if (type === 'milestone') {
        this.toast(`🏆 ${payload.title} (+${D.formatMoney(payload.reward)}) — ${payload.msg}`, 'milestone', 4800);
      } else if (type === 'toast') {
        this.toast(payload.text, payload.type || 'info');
      } else if (type === 'victory') {
        this.openVictoryOverlay();
      } else if (type === 'stateChanged') {
        this.updateHUD();
        if (this.activeModal === 'parking') this.openParkingModal();
        if (this.activeModal === 'transit') this.openTransitModal(payload?.floor || 1);
        if (this.activeModal === 'expandFloor') this.openExpandFloorModal();
      }
    }

    updateHUD() {
      const s = this.sim.state;
      const st = this.sim.stats;
      const geo = this.sim.getGeo();
      const user = global.BM_AUTH?.user;

      this.el.towerName.textContent = user?.towerName || 'Bos Menara';
      this.el.uid.textContent = user?.uid ? `UID: ${user.uid}` : 'UID: —';

      this.el.cash.textContent = D.formatMoney(s.cash);
      this.el.income.textContent = `+${D.formatMoney(st.incomePerSec)} /dtk`;

      const h = Math.round(s.happiness);
      this.el.happy.textContent = h;
      this.el.happyBar.style.width = `${h}%`;
      this.el.happyBar.style.background = h >= 72 ? 'linear-gradient(90deg,#10b981,#22c55e)' : h >= 48 ? 'linear-gradient(90deg,#f59e0b,#eab308)' : 'linear-gradient(90deg,#ef4444,#f97316)';
      this.el.happyEmoji.textContent = h >= 82 ? '😄' : h >= 65 ? '😊' : h >= 48 ? '😐' : '😟';

      this.el.floor.textContent = s.maxBuiltFloor;
      this.el.visitors.textContent = `${st.occupiedSlots}/${st.totalSlots} ruko · ${st.visitorsCount} org`;

      const viewFloor = Math.max(1, Math.min(s.maxBuiltFloor, Math.round(-this.renderer.cam.y / L.FLOOR_H) + 1));
      this.el.floorSlider.max = String(Math.max(1, s.maxBuiltFloor));
      this.el.railMaxLbl.textContent = String(s.maxBuiltFloor);
      if (document.activeElement !== this.el.floorSlider) this.el.floorSlider.value = String(viewFloor);

      if (s.maxBuiltFloor >= D.MAX_FLOORS) {
        this.el.unlockFloorTitle.textContent = 'Puncak 150!';
        this.el.unlockFloorCost.textContent = 'Maksimal 👑';
        this.el.btnUnlockFloor.classList.remove('locked');
      } else {
        const nextF = s.maxBuiltFloor + 1;
        const cost = D.getFloorUnlockCost(nextF);
        const availNext = this.sim.getAvailableWingsForFloor(nextF);
        this.el.unlockFloorTitle.textContent = `Buka LT ${nextF} (4 Ruko)`;
        this.el.unlockFloorCost.textContent = `${D.formatMoney(cost)}${availNext.length > 1 ? ' · Pilih Blok' : ''}`;
        this.el.btnUnlockFloor.classList.toggle('locked', s.cash < cost);
      }

      // Per-floor width expansion button (grow LEFT!)
      const expOpts = this.sim.getAllFloorExpansionOptions();
      const fl1Ruko = this.sim.getFloorRukoCount(this.sim.getFloor(1));
      this.el.dockWidthTitle.textContent = `Lebar LT1: ${fl1Ruko}/12`;
      this.el.dockWidthSub.textContent = expOpts.length > 0 ? `${expOpts.length} blok siap dibuka ←` : 'Semua blok penuh!';

      // Parking dock
      this.el.dockParkLv.textContent = `${geo.parkBays}×${geo.parkDecks}`;
      const pCash = Math.floor(s.parkingCash);
      this.el.dockParkSub.textContent = pCash > 0 ? `Ambil ${D.formatMoney(pCash)}` : `${st.parkedCars}/${st.parkingCapacity} mobil`;
      this.el.parkingBadge.classList.toggle('hidden', pCash <= 0);

      this.el.dockTransitSub.textContent = `Lv.${s.liftSpeedLevel} · ${st.activeLiftFloors} lift`;
    }

    toast(text, type = 'info', duration = 3000) {
      const div = document.createElement('div');
      div.className = `toast ${type}`;
      div.textContent = text;
      this.el.toastContainer.appendChild(div);
      setTimeout(() => {
        div.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
        div.style.opacity = '0'; div.style.transform = 'translateY(-8px)';
        setTimeout(() => div.remove(), 260);
      }, duration);
    }

    copyText(text, label = 'UID') {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(() => this.toast(`${label} "${text}" disalin!`, 'success')).catch(() => {});
      } else {
        this.toast(`${label}: ${text}`, 'info');
      }
    }

    showOnboarding() {
      const auth = global.BM_AUTH;
      const uid = auth?.user?.uid || 'BM-LOKAL';
      this.el.onboardUidChip.textContent = `UID Kamu: ${uid}`;
      this.el.onboardDesc.innerHTML = auth?.isLoggedIn()
        ? `Akun Google <strong>${auth.user.displayName}</strong> terhubung ke MySQL! Beri nama menaramu untuk mulai.`
        : `Mode Lokal — beri nama menaramu dulu! (Hubungkan server MySQL untuk Login Google &amp; teman online.)`;
      this.el.inputTowerName.value = '';
      this.el.onboardError.classList.add('hidden');
      this.el.onboardingOverlay.classList.remove('hidden');
    }

    openModal(title, subtitle, bodyHTML) {
      this.el.modalTitle.textContent = title;
      this.el.modalSubtitle.textContent = subtitle || '';
      this.el.modalBody.innerHTML = bodyHTML;
      this.el.modalBackdrop.classList.remove('hidden');
    }

    closeModal() {
      this.activeModal = null;
      this.el.modalBackdrop.classList.add('hidden');
    }

    // ---- Account & Google Sign-In Modal ----

    openAccountModal() {
      this.activeModal = 'account';
      const auth = global.BM_AUTH;
      const status = auth.getStatus();
      const user = status.user || {};

      const statusBadge = status.mode === 'mysql'
        ? `<span class="status-pill status-online">● MySQL Online</span>`
        : `<span class="status-pill status-offline">● Mode Lokal (Offline)</span>`;

      this.openModal(
        `👤 Akun & Profil Menara`,
        status.mode === 'mysql' ? 'Tersinkron ke database MySQL.' : 'Bisa main lokal; jalankan server MySQL untuk Login Google & teman.',
        `
          <div class="info-box" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
            <div>
              <div style="margin-bottom:6px">${statusBadge}</div>
              <div style="font-size:15px;font-weight:900">${user.towerName || 'Menara Belum Dinamai'}</div>
              <div style="font-size:12px;color:#475569">${user.displayName || 'Bos'}${user.email ? ` · ${user.email}` : ''}</div>
            </div>
            <div style="text-align:right">
              <div class="uid-chip" id="chip-copy-uid" style="cursor:pointer" title="Klik untuk salin UID">📋 ${user.uid || 'BM-—'}</div>
              <div style="font-size:10px;color:#64748b;margin-top:3px">Klik UID untuk salin &amp; kirim ke teman</div>
            </div>
          </div>

          <div class="info-box">
            <strong>Ubah Nama Menara</strong>
            <div class="btn-row" style="margin-top:8px">
              <input id="edit-tower-name" class="text-input" type="text" maxlength="32" value="${user.towerName || ''}" placeholder="Nama Menara baru" />
              <button id="btn-save-tname" class="action-btn action-emerald" style="width:auto;padding:0 16px">Simpan</button>
            </div>
          </div>

          <div class="info-box" id="google-auth-box">
            ${status.loggedIn
              ? `<p style="font-size:12.5px;color:#059669;font-weight:700;margin-bottom:8px">✅ Login Google aktif — progres tersimpan otomatis ke MySQL.</p>
                 <div class="btn-row">
                   <button id="btn-sync-now" class="action-btn action-sky">☁️ Sinkron Sekarang</button>
                   <button id="btn-logout" class="action-btn action-danger">Keluar</button>
                 </div>`
              : `<strong style="display:block;margin-bottom:6px">Login dengan Akun Google</strong>
                 <p style="font-size:12px;color:#475569;margin-bottom:8px">Simpan progres menara ke MySQL, dapatkan UID permanen, dan tambah teman untuk saling lihat progres.</p>
                 <div id="google-btn-wrap" class="google-btn-wrap"></div>`
            }
          </div>
        `
      );

      document.getElementById('chip-copy-uid')?.addEventListener('click', () => {
        if (user.uid) this.copyText(user.uid, 'UID');
      });

      document.getElementById('btn-save-tname')?.addEventListener('click', async () => {
        try {
          const val = document.getElementById('edit-tower-name').value;
          const saved = await auth.setTowerName(val);
          this.toast(`Nama menara diperbarui: "${saved}"!`, 'success');
          this.updateHUD();
        } catch (err) { this.toast(err.message, 'error'); }
      });

      document.getElementById('btn-sync-now')?.addEventListener('click', async () => {
        try {
          await auth.pushCloudSave(this.sim.state, this.sim.exportSaveSummary());
          this.toast('Progres berhasil disinkronkan ke MySQL!', 'success');
        } catch (err) { this.toast(err.message, 'error'); }
      });

      document.getElementById('btn-logout')?.addEventListener('click', () => {
        auth.logout();
        this.toast('Berhasil keluar dari akun Google.');
        this.openAccountModal();
      });

      const gWrap = document.getElementById('google-btn-wrap');
      if (gWrap) {
        if (status.mode !== 'mysql') {
          gWrap.innerHTML = `<div style="font-size:12px;color:#92400e;background:#fffbeb;padding:10px;border-radius:10px;width:100%">
            Server MySQL belum terhubung. Buka <b>SETUP_MYSQL.md</b> lalu jalankan <code>npm install && npm start</code> dan buka <code>http://localhost:3000</code>.
          </div>`;
        } else {
          auth.renderGoogleButton(
            gWrap,
            (data) => {
              if (data.save) {
                this.sim.applyLoadedState(data.save);
                this.renderer.focusFloor(1);
              }
              this.toast(`Login berhasil! Halo ${data.user.displayName}`, 'success');
              this.closeModal();
              if (data.needsTowerName) this.showOnboarding();
            },
            (errMsg) => this.toast(errMsg, 'error')
          );
        }
      }
    }

    // ---- Friends Modal (Add by UID + View Friend Progress + Leaderboard) ----

    async openFriendsModal() {
      this.activeModal = 'friends';
      const auth = global.BM_AUTH;
      const myUid = auth?.user?.uid || '—';

      if (!auth.isLoggedIn()) {
        this.openModal(
          `👥 Teman & Peringkat`,
          `Login Google + server MySQL untuk menambah teman lewat UID.`,
          `
            <div class="info-box" style="text-align:center">
              <div style="margin-bottom:8px">UID Lokal Kamu</div>
              <div class="uid-chip" id="chip-f-uid" style="cursor:pointer">📋 ${myUid}</div>
              <p style="font-size:12.5px;color:#475569;margin-top:12px">
                Fitur <strong>Tambah Teman by UID</strong> &amp; <strong>Lihat Progres Teman</strong> tersimpan di database MySQL. Login akun Google di menu Akun terlebih dahulu!
              </p>
              <button id="btn-goto-acc" class="action-btn action-sky" style="margin-top:12px">👤 Buka Menu Login Google</button>
            </div>
          `
        );
        document.getElementById('chip-f-uid')?.addEventListener('click', () => this.copyText(myUid, 'UID'));
        document.getElementById('btn-goto-acc')?.addEventListener('click', () => this.openAccountModal());
        return;
      }

      const tabHTML = `
        <div class="chip-row">
          <button class="chip ${this.friendsTab === 'list' ? 'active' : ''}" data-ftab="list">👥 Daftar Teman</button>
          <button class="chip ${this.friendsTab === 'top' ? 'active' : ''}" data-ftab="top">🏆 Peringkat Global</button>
        </div>
      `;

      const addBox = `
        <div class="info-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">
            <strong style="font-size:12.5px">Tambah Teman dengan UID</strong>
            <span class="uid-chip" id="chip-my-uid" style="cursor:pointer;font-size:11px;padding:3px 10px">UID Kamu: ${myUid}</span>
          </div>
          <div class="btn-row" style="margin-top:0">
            <input id="input-friend-uid" class="text-input" type="text" placeholder="Contoh: BM-8F4K2A" style="text-transform:uppercase" />
            <button id="btn-add-friend" class="action-btn action-emerald" style="width:auto;padding:0 16px">＋ Tambah</button>
          </div>
        </div>
      `;

      this.openModal(`👥 Teman & Peringkat`, `Bagikan UID kamu agar teman bisa melihat progres menaramu!`, `${tabHTML}${addBox}<div id="friends-list-area">Memuat data dari MySQL...</div>`);

      this.el.modalBody.querySelectorAll('[data-ftab]').forEach((b) => {
        b.addEventListener('click', () => {
          this.friendsTab = b.dataset.ftab;
          this.openFriendsModal();
        });
      });
      document.getElementById('chip-my-uid')?.addEventListener('click', () => this.copyText(myUid, 'UID'));
      document.getElementById('btn-add-friend')?.addEventListener('click', async () => {
        const uid = document.getElementById('input-friend-uid').value.trim();
        try {
          const res = await auth.addFriendByUid(uid);
          this.toast(`✅ ${res.friend.towerName} (${res.friend.uid}) ditambahkan!`, 'success');
          this.openFriendsModal();
        } catch (err) { this.toast(err.message, 'error'); }
      });

      const area = document.getElementById('friends-list-area');
      try {
        const items = this.friendsTab === 'list' ? await auth.listFriends() : await auth.getLeaderboard();
        if (!area) return;
        if (items.length === 0) {
          area.innerHTML = `<div class="info-box" style="text-align:center;color:#64748b;font-size:12.5px">
            ${this.friendsTab === 'list' ? 'Belum ada teman. Minta UID temanmu lalu tambahkan di atas!' : 'Belum ada data peringkat.'}
          </div>`;
          return;
        }
        area.innerHTML = items.map((f, idx) => {
          const name = f.towerName || f.tower_name || f.displayName || f.display_name || 'Menara';
          const avatar = f.avatarUrl || f.avatar_url;
          const fl = f.maxBuiltFloor || f.max_built_floor || 1;
          const rk = f.rukoPerFloor || f.ruko_per_floor || 4;
          const earn = f.totalEarned ?? f.total_earned ?? 0;
          const hap = Math.round(f.happiness ?? 78);
          return `
            <div class="friend-card">
              <div class="friend-meta">
                <div class="friend-avatar">${avatar ? `<img src="${avatar}" alt="" />` : (name[0] || 'B').toUpperCase()}</div>
                <div>
                  <div style="font-size:13.5px;font-weight:900">${this.friendsTab === 'top' ? `#${idx + 1} ` : ''}${name}</div>
                  <div style="font-size:11px;color:#475569;font-weight:600">
                    ${f.uid} · LT ${fl} · ${rk} ruko · 😊${hap}% · ${D.formatMoney(earn)}
                  </div>
                </div>
              </div>
              <div class="friend-actions">
                <button class="mini-btn action-sky" data-view-uid="${f.uid}">Lihat</button>
                ${this.friendsTab === 'list' ? `<button class="mini-btn action-danger" data-del-uid="${f.uid}">✕</button>` : ''}
              </div>
            </div>
          `;
        }).join('');

        area.querySelectorAll('[data-view-uid]').forEach((b) => {
          b.addEventListener('click', () => this.openFriendDetailModal(b.dataset.viewUid));
        });
        area.querySelectorAll('[data-del-uid]').forEach((b) => {
          b.addEventListener('click', async () => {
            await auth.removeFriend(b.dataset.delUid);
            this.toast('Teman dihapus.');
            this.openFriendsModal();
          });
        });
      } catch (err) {
        if (area) area.innerHTML = `<div class="form-error">${err.message}</div>`;
      }
    }

    async openFriendDetailModal(uid) {
      this.activeModal = 'friendDetail';
      this.openModal(`🏢 Memuat Progres ${uid}...`, 'Mengambil snapshot menara dari MySQL', `<p>Sebentar ya...</p>`);
      try {
        const p = await global.BM_AUTH.getPlayerProgress(uid);
        const previewHTML = (p.floorPreview || []).slice().reverse().map((fl) => {
          const cells = [];
          const rukoCount = (p.widthTier || 1) * 4;
          for (let i = 0; i < rukoCount; i++) {
            const sl = fl.slots[i];
            const icon = sl ? (D.STAND_MAP[sl.standId]?.icon || '🏪') : '·';
            cells.push(`<div class="preview-slot" title="${sl ? D.STAND_MAP[sl.standId]?.name : 'Kosong'}">${icon}</div>`);
            if ((i + 1) % 4 === 0) {
              const core = fl.cores?.[Math.floor(i / 4)] || {};
              cells.push(`<div class="preview-core">${core.lift ? '🛗' : (core.escalator ? '↗' : '🪜')}</div>`);
            }
          }
          return `<div class="preview-floor-row"><span class="preview-floor-lbl">LT ${fl.num}</span>${cells.join('')}</div>`;
        }).join('');

        this.openModal(
          `🏢 ${p.towerName}`,
          `Milik ${p.displayName} · UID: ${p.uid}`,
          `
            <div class="kv-grid">
              <div class="kv-item"><label>Lantai Tertinggi</label><span>${p.maxBuiltFloor} / 150</span></div>
              <div class="kv-item"><label>Lebar Gedung</label><span>${p.rukoPerFloor} Ruko / lantai</span></div>
              <div class="kv-item"><label>Gedung Parkir</label><span>Lebar ${p.parkingWidthLevel} · ${p.parkingHeightLevel} Tingkat</span></div>
              <div class="kv-item"><label>Kepuasan Pengunjung</label><span>😊 ${Math.round(p.happiness)}%</span></div>
              <div class="kv-item"><label>Total Kekayaan</label><span>${D.formatMoney(p.totalEarned)}</span></div>
              <div class="kv-item"><label>Pendapatan/dtk</label><span>+${D.formatMoney(p.incomePerSec)}</span></div>
            </div>
            <h4 style="font-size:12.5px;margin:10px 0 6px;color:#334155">Cuplikan Struktur Lantai (12 lantai terbawah)</h4>
            ${previewHTML || '<p style="font-size:12px;color:#64748b">Belum ada data lantai tersimpan.</p>'}
            <button id="btn-back-friends" class="action-btn action-slate" style="margin-top:12px">← Kembali ke Daftar Teman</button>
          `
        );
        document.getElementById('btn-back-friends')?.addEventListener('click', () => this.openFriendsModal());
      } catch (err) {
        this.toast(err.message, 'error');
        this.openFriendsModal();
      }
    }

    // ---- Stand Picker Modal ----

    openBuildStandModal(floorNum, slotIdx) {
      this.activeModal = 'buildStand';
      const cats = ['Semua', 'Kuliner', 'Retail', 'Edukasi', 'Fashion', 'Bisnis', 'Mewah', 'Hiburan'];
      const chipsHTML = cats.map((c) => `<button class="chip ${this.standCategory === c ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('');
      const list = D.STAND_TYPES.filter((st) => this.standCategory === 'Semua' || st.category === this.standCategory);

      const cardsHTML = list.map((def) => {
        const unlocked = floorNum >= def.minFloor;
        const cost = D.getStandBuildCost(def.id, floorNum);
        const income = D.getStandBaseIncome(def.id, floorNum, 1);
        const canAfford = unlocked && this.sim.state.cash >= cost;
        return `
          <div class="stand-card ${unlocked ? '' : 'locked'}">
            <div class="stand-head">
              <div class="stand-icon-box" style="background:${def.wallColor};border:1.5px solid ${def.color}40">${def.icon}</div>
              <div><h4>${def.name}</h4><div class="stand-cat">${def.category} · 😊 +${def.happinessBonus}</div></div>
            </div>
            <p class="stand-desc">${def.desc}</p>
            <div class="stand-stats"><span>+${D.formatMoney(income)}/dtk</span><span>${unlocked ? 'Siap' : `LT ${def.minFloor}+`}</span></div>
            <button class="action-btn ${canAfford ? 'action-emerald' : 'action-slate'}" data-build="${def.id}" ${unlocked && canAfford ? '' : 'disabled'}>
              ${unlocked ? `Bangun · ${D.formatMoney(cost)}` : `Terkunci (LT ${def.minFloor}+)`}
            </button>
          </div>
        `;
      }).join('');

      this.openModal(
        `Isi Ruko ${D.getSlotLabel(floorNum, slotIdx)}`,
        `Pilih stand untuk menghasilkan uang. Setiap 4 ruko terisi penuh memberi bonus +10%!`,
        `<div class="chip-row">${chipsHTML}</div><div class="stand-grid">${cardsHTML}</div>`
      );

      this.el.modalBody.querySelectorAll('[data-cat]').forEach((btn) => {
        btn.addEventListener('click', () => { this.standCategory = btn.dataset.cat; this.openBuildStandModal(floorNum, slotIdx); });
      });
      this.el.modalBody.querySelectorAll('[data-build]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.sim.buildStand(floorNum, slotIdx, btn.dataset.build);
          if (res.ok) this.closeModal();
          else this.toast(res.msg, 'error');
        });
      });
    }

    // ---- Stand Manage Modal ----

    openManageStandModal(floorNum, slotIdx) {
      this.activeModal = 'manageStand';
      const floor = this.sim.getFloor(floorNum);
      const slot = floor?.slots[slotIdx];
      if (!slot) return this.closeModal();
      const def = D.STAND_MAP[slot.standId];
      const syn = this.sim.getFloorSynergy(floor);
      const hMult = this.sim.getHappinessMultiplier();
      const curIncome = D.getStandBaseIncome(slot.standId, floorNum, slot.level) * syn.mult * hMult;
      const isMax = slot.level >= D.MAX_STAND_LEVEL;
      const upCost = D.getStandUpgradeCost(slot.standId, floorNum, slot.level);
      const nextIncome = isMax ? curIncome : D.getStandBaseIncome(slot.standId, floorNum, slot.level + 1) * syn.mult * hMult;
      const refund = Math.round(D.getStandBuildCost(slot.standId, floorNum) * 0.5);
      const canUp = !isMax && this.sim.state.cash >= upCost;

      this.openModal(
        `${def.icon} ${def.name} — Ruko ${D.getSlotLabel(floorNum, slotIdx)}`,
        `Level ${slot.level} / ${D.MAX_STAND_LEVEL} · ${'★'.repeat(slot.level)}${'☆'.repeat(D.MAX_STAND_LEVEL - slot.level)}`,
        `
          <div class="kv-grid">
            <div class="kv-item"><label>Pendapatan Saat Ini</label><span>+${D.formatMoney(curIncome)} /dtk</span></div>
            <div class="kv-item"><label>Bayaran per Pengunjung</label><span>${D.formatMoney(D.getStandVisitPay(slot.standId, floorNum, slot.level) * syn.mult * hMult)}</span></div>
            <div class="kv-item"><label>Bonus Kepuasan</label><span>😊 +${def.happinessBonus}</span></div>
            <div class="kv-item"><label>Sinergi Lantai ${floorNum}</label><span>${syn.labels.length ? syn.labels.join(', ') : 'Belum ada'}</span></div>
          </div>
          <div class="info-box">
            ${isMax ? '<strong>🎉 Level Maksimal!</strong>' : `<strong>Tingkatkan ke Lv.${slot.level + 1}:</strong> +${D.formatMoney(nextIncome)}/dtk`}
          </div>
          <button id="btn-up-stand" class="action-btn ${canUp ? 'action-gold' : 'action-slate'}" ${canUp ? '' : 'disabled'}>
            ${isMax ? 'Level Maksimal' : `⬆️ Tingkatkan (Lv.${slot.level + 1}) · ${D.formatMoney(upCost)}`}
          </button>
          <div class="btn-row">
            <button id="btn-replace-stand" class="action-btn action-sky">🔄 Ganti Stand</button>
            <button id="btn-del-stand" class="action-btn action-danger">🗑️ Hapus (+${D.formatMoney(refund)})</button>
          </div>
        `
      );

      document.getElementById('btn-up-stand')?.addEventListener('click', () => {
        const res = this.sim.upgradeStand(floorNum, slotIdx);
        if (res.ok) this.openManageStandModal(floorNum, slotIdx);
        else this.toast(res.msg, 'error');
      });
      document.getElementById('btn-replace-stand')?.addEventListener('click', () => {
        this.sim.demolishStand(floorNum, slotIdx);
        this.openBuildStandModal(floorNum, slotIdx);
      });
      document.getElementById('btn-del-stand')?.addEventListener('click', () => {
        this.sim.demolishStand(floorNum, slotIdx);
        this.closeModal();
      });
    }

    // ---- Parking Modal (LEBAR + TINGKAT terpisah!) ----

    openParkingModal() {
      this.activeModal = 'parking';
      const s = this.sim.state;
      const geo = this.sim.getGeo();
      const nextW = D.PARKING_WIDTH_LEVELS[s.parkingWidthLevel] || null;
      const nextH = D.PARKING_HEIGHT_LEVELS[s.parkingHeightLevel] || null;
      const pCash = Math.floor(s.parkingCash);

      this.openModal(
        `🅿️ Gedung Parkir Samping`,
        `Ukuran saat ini: ${geo.parkBays} slot × ${geo.parkDecks} tingkat = ${geo.parkBays * geo.parkDecks} mobil`,
        `
          <div class="kv-grid">
            <div class="kv-item"><label>Mobil Terparkir</label><span>${this.sim.stats.parkedCars} / ${geo.parkBays * geo.parkDecks}</span></div>
            <div class="kv-item"><label>Tarif per Mobil</label><span>${D.formatMoney(geo.parkFee * this.sim.getHappinessMultiplier())}</span></div>
            <div class="kv-item"><label>Lebar Parkir</label><span>${geo.parkBays} slot (Lv.${s.parkingWidthLevel}/4)</span></div>
            <div class="kv-item"><label>Tingkat Parkir</label><span>${geo.parkDecks} tingkat (Lv.${s.parkingHeightLevel}/6)</span></div>
          </div>

          <div class="info-box" style="text-align:center">
            <div style="font-size:12px;color:#475569;margin-bottom:4px">Uang Parkir Siap Diambil (${geo.parkAutoCollect ? 'Kasir Otomatis ✅' : 'Ambil Manual'})</div>
            <div style="font-size:22px;font-weight:900;color:#059669;margin-bottom:8px">${D.formatMoney(pCash)}</div>
            <button id="btn-collect-park" class="action-btn action-emerald" ${pCash > 0 ? '' : 'disabled'}>
              ${geo.parkAutoCollect && pCash === 0 ? 'Otomatis Masuk ke Kas!' : `💰 Ambil Pemasukan Parkir`}
            </button>
          </div>

          <div class="info-box">
            <strong>↔️ Lebarkan Parkir (Menyamping)</strong>
            <p style="font-size:12px;color:#475569;margin:4px 0 8px">
              ${nextW ? `Berikutnya: <b>${nextW.baysPerDeck} slot/lantai</b> &amp; pengali tarif ${nextW.feeMult}×` : 'Sudah lebar maksimal (10 slot/lantai)!'}
            </p>
            <button id="btn-up-park-w" class="action-btn ${nextW && s.cash >= nextW.cost ? 'action-sky' : 'action-slate'}" ${nextW && s.cash >= nextW.cost ? '' : 'disabled'}>
              ${nextW ? `↔️ Lebarkan · ${D.formatMoney(nextW.cost)}` : 'Lebar Maksimal'}
            </button>
          </div>

          <div class="info-box">
            <strong>🏗️ Tambah Tingkat Parkir (Ke Atas)</strong>
            <p style="font-size:12px;color:#475569;margin:4px 0 8px">
              ${nextH ? `Berikutnya: <b>${nextH.label}</b> · Tarif dasar ${D.formatMoney(nextH.baseFee)}${nextH.autoCollect ? ' · Kasir Otomatis!' : ''}` : 'Sudah tingkat maksimal (6 tingkat)!'}
            </p>
            <button id="btn-up-park-h" class="action-btn ${nextH && s.cash >= nextH.cost ? 'action-gold' : 'action-slate'}" ${nextH && s.cash >= nextH.cost ? '' : 'disabled'}>
              ${nextH ? `⬆️ Tambah Tingkat · ${D.formatMoney(nextH.cost)}` : 'Tingkat Maksimal'}
            </button>
          </div>
        `
      );

      document.getElementById('btn-collect-park')?.addEventListener('click', () => {
        const got = this.sim.collectParkingCash();
        if (got > 0) this.toast(`💰 Berhasil ambil ${D.formatMoney(got)}!`, 'success');
      });
      document.getElementById('btn-up-park-w')?.addEventListener('click', () => {
        const res = this.sim.upgradeParkingWidth();
        if (!res.ok) this.toast(res.msg, 'error');
      });
      document.getElementById('btn-up-park-h')?.addEventListener('click', () => {
        const res = this.sim.upgradeParkingHeight();
        if (!res.ok) this.toast(res.msg, 'error');
      });
    }

    // ---- Unlock Next Floor (4 ruko saja, pilih blok jika lantai bawah > 1 blok!) ----

    triggerUnlockNextFloor() {
      const nextF = this.sim.state.maxBuiltFloor + 1;
      if (nextF > D.MAX_FLOORS) {
        this.toast('Sudah mencapai puncak maksimal Lantai 150!', 'info');
        return;
      }
      const avail = this.sim.getAvailableWingsForFloor(nextF);
      if (avail.length > 1) {
        this.openChooseNextFloorWingModal(nextF);
        return;
      }
      const res = this.sim.unlockNextFloor(avail[0] ?? 0);
      if (res.ok) {
        this.renderer.focusFloor(res.floor);
        this.toast(`🎉 Lantai ${res.floor} (Blok ${D.WING_NAMES[res.wingIdx]}, 4 ruko) dibuka!`, 'success');
      } else {
        this.toast(res.msg, 'error');
      }
    }

    openChooseNextFloorWingModal(nextFloor) {
      this.activeModal = 'chooseWing';
      const cost = D.getFloorUnlockCost(nextFloor);
      const canAfford = this.sim.state.cash >= cost;
      const below = this.sim.getFloor(nextFloor - 1);

      const order = [2, 1, 0]; // visual kiri -> kanan
      const colsHTML = order.map((w) => {
        const supported = Boolean(below?.wings[w]);
        return `
          <div class="info-box" style="text-align:center;margin-bottom:0;opacity:${supported ? 1 : 0.45}">
            <div style="font-size:22px;margin-bottom:4px">${w === 2 ? '↖️' : w === 1 ? '⬆️' : '↗️'}</div>
            <div style="font-weight:900;font-size:13.5px">Blok ${D.WING_NAMES[w]}</div>
            <div style="font-size:11px;color:#475569;margin:4px 0 8px">
              ${supported ? '4 ruko + 1 tangga' : `Belum ada di LT ${nextFloor - 1}`}
            </div>
            <button
              class="action-btn ${supported && canAfford ? 'action-emerald' : 'action-slate'}"
              data-pick-wing="${w}"
              ${supported && canAfford ? '' : 'disabled'}
            >
              ${supported ? `Bangun · ${D.formatMoney(cost)}` : 'Tanpa Penopang'}
            </button>
          </div>
        `;
      }).join('');

      this.openModal(
        `🏗️ Buka Lantai ${nextFloor} — Pilih Blok`,
        `Setiap lantai baru selalu dimulai dari 1 blok (4 ruko + 1 tangga). Pilih posisi blok di atas Lantai ${nextFloor - 1}:`,
        `
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${colsHTML}</div>
          <p style="font-size:11.5px;color:#64748b;margin-top:10px;text-align:center">
            ⬅️ Gedung melebar ke kiri · Gedung Parkir tetap di kanan Blok Kanan 🅿️
          </p>
        `
      );

      this.el.modalBody.querySelectorAll('[data-pick-wing]').forEach((b) => {
        b.addEventListener('click', () => {
          const w = Number(b.dataset.pickWing);
          const res = this.sim.unlockNextFloor(w);
          if (res.ok) {
            this.closeModal();
            this.renderer.focusFloor(res.floor);
            this.toast(`🎉 LT ${res.floor} Blok ${D.WING_NAMES[w]} (4 ruko) dibuka!`, 'success');
          } else {
            this.toast(res.msg, 'error');
          }
        });
      });
    }

    // ---- Expand Existing Floor Wings to the LEFT (per floor!) ----

    openExpandFloorModal() {
      this.activeModal = 'expandFloor';
      const s = this.sim.state;
      const rows = [];
      for (let f = s.maxBuiltFloor; f >= 1; f--) {
        const fl = this.sim.getFloor(f);
        if (!fl || !fl.unlocked) continue;
        const rukoCount = this.sim.getFloorRukoCount(fl);
        const avail = this.sim.getAvailableWingsForFloor(f);
        const badges = [2, 1, 0].map((w) => {
          if (fl.wings[w]) {
            return `<span class="status-pill status-online" style="font-size:10.5px">✓ ${D.WING_NAMES[w]}</span>`;
          }
          if (avail.includes(w)) {
            const cost = D.getWingExpandCost(f, w);
            const ok = s.cash >= cost;
            return `<button class="mini-btn ${ok ? 'action-sky' : 'action-slate'}" data-exp-f="${f}" data-exp-w="${w}" ${ok ? '' : 'disabled'}>
              ＋ ${D.WING_NAMES[w]} · ${D.formatMoney(cost)}
            </button>`;
          }
          return `<span class="status-pill" style="background:#f1f5f9;color:#94a3b8;font-size:10px">🔒 ${D.WING_NAMES[w]}</span>`;
        }).join('');

        rows.push(`
          <div class="friend-card" style="flex-wrap:wrap">
            <div>
              <div style="font-weight:900;font-size:13px">Lantai ${f}</div>
              <div style="font-size:11px;color:#475569">${rukoCount} / 12 ruko</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${badges}</div>
          </div>
        `);
      }

      this.openModal(
        `↔️ Lebarkan Gedung (Ke Kiri)`,
        `Setiap lantai dilebarkan terpisah per blok (+4 ruko + 1 Core Tangga). Gedung Parkir tetap di kanan!`,
        rows.join('') || '<p>Belum ada lantai yang bisa dilebarkan.</p>'
      );

      this.el.modalBody.querySelectorAll('[data-exp-f]').forEach((b) => {
        b.addEventListener('click', () => {
          const f = Number(b.dataset.expF);
          const w = Number(b.dataset.expW);
          const res = this.sim.expandFloorWing(f, w);
          if (res.ok) {
            this.renderer.focusFloor(f);
            this.toast(`↔️ LT ${f} ditambah Blok ${D.WING_NAMES[w]}!`, 'milestone', 3500);
          } else {
            this.toast(res.msg, 'error');
          }
        });
      });
    }

    // ---- Transit & Lift Modal (Hanya blok yang terbuka pada lantai ini!) ----

    openTransitModal(focusFloor = 1) {
      this.activeModal = 'transit';
      const s = this.sim.state;
      const floorNum = Math.max(1, Math.min(s.maxBuiltFloor, focusFloor));
      const floor = this.sim.getFloor(floorNum);
      const liftCfg = this.sim.getLiftConfig();
      const nextLift = D.LIFT_SPEED_LEVELS[s.liftSpeedLevel] || null;

      const coreRows = [];
      for (const c of [2, 1, 0]) {
        if (!floor?.wings[c]) continue;
        const core = floor.cores[c] || {};
        const escCost = D.getEscalatorCost(floorNum, c);
        const liftCost = D.getLiftCost(floorNum, c);
        coreRows.push(`
          <div class="info-box">
            <strong>Tangga Blok ${D.WING_NAMES[c]} — Lantai ${floorNum}</strong>
            <div class="btn-row" style="margin-top:8px">
              <button class="action-btn ${core.escalator ? 'action-slate' : (s.cash >= escCost ? 'action-sky' : 'action-slate')}" data-esc-core="${c}" ${core.escalator || s.cash < escCost ? 'disabled' : ''}>
                ${core.escalator ? '✅ Eskalator Aktif' : `Eskalator · ${D.formatMoney(escCost)}`}
              </button>
              <button class="action-btn ${core.lift ? 'action-slate' : (s.cash >= liftCost ? 'action-violet' : 'action-slate')}" data-lift-core="${c}" ${core.lift || s.cash < liftCost ? 'disabled' : ''}>
                ${core.lift ? '✅ Lift Aktif' : `Lift · ${D.formatMoney(liftCost)}`}
              </button>
            </div>
          </div>
        `);
      }

      this.openModal(
        `🛗 Lift & Eskalator — Lantai ${floorNum}`,
        `Hanya menampilkan blok yang sudah dibuka di Lantai ${floorNum}.`,
        `
          ${coreRows.join('')}
          <div class="info-box">
            <strong>Kecepatan Semua Lift: ${liftCfg.label} (Lv.${liftCfg.level})</strong>
            <p style="font-size:12px;color:#475569;margin:4px 0 8px">Kapasitas: <b>${liftCfg.capacity} orang</b> · Kecepatan: <b>${liftCfg.speed.toFixed(1)} lt/dtk</b></p>
            ${nextLift ? `<button id="btn-up-lift-spd" class="action-btn ${s.cash >= nextLift.cost ? 'action-gold' : 'action-slate'}" ${s.cash >= nextLift.cost ? '' : 'disabled'}>⚡ Upgrade ke ${nextLift.label} · ${D.formatMoney(nextLift.cost)}</button>` : '<strong>👑 Kecepatan Lift Maksimal!</strong>'}
          </div>
        `
      );

      this.el.modalBody.querySelectorAll('[data-esc-core]').forEach((b) => {
        b.addEventListener('click', () => {
          const res = this.sim.unlockEscalator(floorNum, Number(b.dataset.escCore));
          if (!res.ok) this.toast(res.msg, 'error');
        });
      });
      this.el.modalBody.querySelectorAll('[data-lift-core]').forEach((b) => {
        b.addEventListener('click', () => {
          const res = this.sim.unlockLift(floorNum, Number(b.dataset.liftCore));
          if (!res.ok) this.toast(res.msg, 'error');
        });
      });
      document.getElementById('btn-up-lift-spd')?.addEventListener('click', () => {
        const res = this.sim.upgradeLiftSpeed();
        if (!res.ok) this.toast(res.msg, 'error');
      });
    }

    // ---- Stats & Milestones Modal ----

    openStatsModal() {
      this.activeModal = 'stats';
      const s = this.sim.state;
      const geo = this.sim.getGeo();
      const msHTML = D.MILESTONES.map((m) => {
        const done = s.maxBuiltFloor >= m.floor;
        return `<div class="milestone-row ${done ? 'done' : ''}">
          <span><strong>${done ? '✅' : '🏁'} LT ${m.floor}</strong> — ${m.title}</span>
          <span style="font-weight:800;color:${done ? '#059669' : '#64748b'}">+${D.formatMoney(m.reward)}</span>
        </div>`;
      }).join('');

      this.openModal(
        `📊 Statistik & Target 150 Lantai`,
        `Lebar gedung: ${geo.rukoCount} ruko (${geo.coreCount} tangga) · Parkir: ${geo.parkBays}×${geo.parkDecks}`,
        `
          <div class="kv-grid">
            <div class="kv-item"><label>Total Kekayaan</label><span>${D.formatMoney(s.totalEarned)}</span></div>
            <div class="kv-item"><label>Ruko Terisi</label><span>${this.sim.stats.occupiedSlots} / ${this.sim.stats.totalSlots}</span></div>
            <div class="kv-item"><label>Pengunjung Dilayani</label><span>${D.formatNumber(s.totalVisitorsServed)}</span></div>
            <div class="kv-item"><label>Mobil Parkir Dilayani</label><span>${D.formatNumber(s.totalCarsServed)}</span></div>
          </div>
          <h4 style="font-size:13px;margin:10px 0 6px;color:#334155">Target Pencapaian</h4>
          ${msHTML}
          <div class="btn-row" style="margin-top:14px">
            <button id="btn-manual-save" class="action-btn action-emerald">💾 Simpan Sekarang</button>
            <button id="btn-reset-game" class="action-btn action-danger">🔄 Mulai Ulang</button>
          </div>
        `
      );

      document.getElementById('btn-manual-save')?.addEventListener('click', () => {
        this.sim.save();
        this.toast('Permainan berhasil disimpan!', 'success');
      });
      document.getElementById('btn-reset-game')?.addEventListener('click', () => {
        if (confirm('Yakin ingin menghapus progres dan mulai ulang dari Lantai 1?')) {
          this.sim.reset();
          this.renderer.focusFloor(1);
          this.closeModal();
          this.toast('Permainan dimulai ulang!');
        }
      });
    }

    openVictoryOverlay() {
      const s = this.sim.state;
      this.el.victoryStats.innerHTML = `
        <div class="kv-item"><label>Total Pendapatan</label><span>${D.formatMoney(s.totalEarned)}</span></div>
        <div class="kv-item"><label>Pengunjung</label><span>${D.formatNumber(s.totalVisitorsServed)}</span></div>
      `;
      this.el.victoryOverlay.classList.remove('hidden');
    }
  }

  global.UIController = UIController;
})(window);
