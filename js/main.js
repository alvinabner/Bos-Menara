/* ==========================================================================
   BOS MENARA — Main Entry & Animation Loop
   ========================================================================== */

(function () {
  'use strict';

  async function boot() {
    const canvas = document.getElementById('game-canvas');
    const sim = new window.TowerSimulation();
    const loadInfo = sim.load();

    // Inisialisasi Auth / MySQL (graceful fallback ke mode lokal bila server belum jalan)
    const authRes = await window.BM_AUTH.init();
    if (authRes.restoredOnline && authRes.save) {
      sim.applyLoadedState(authRes.save);
    }

    const renderer = new window.TowerRenderer(canvas, sim);
    const ui = new window.UIController(sim, renderer);

    // Tampilkan modal pembuatan Nama Menara bila pertama kali masuk!
    if (window.BM_AUTH.needsTowerName) {
      ui.showOnboarding();
    } else if (loadInfo.loaded && loadInfo.offlineEarned > 0) {
      ui.toast(
        `👋 Selamat datang kembali! Selama pergi kamu dapat ${window.BM_DATA.formatMoney(loadInfo.offlineEarned)}!`,
        'milestone',
        5000
      );
    }

    let lastTime = performance.now();
    let hudTimer = 0;

    function frame(now) {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      sim.update(rawDt);
      renderer.render(rawDt);

      hudTimer += rawDt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        ui.updateHUD();
      }
      requestAnimationFrame(frame);
    }

    window.addEventListener('beforeunload', () => sim.save());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) sim.save();
    });

    window.BOS_MENARA = { sim, renderer, ui, auth: window.BM_AUTH };
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
