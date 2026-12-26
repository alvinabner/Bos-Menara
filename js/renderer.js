/* ==========================================================================
   BOS MENARA — High-DPI 2D Animated Canvas Tower Renderer
   Mendukung lebar 4/8/12 ruko, hingga 3 Core (Tangga/Esk/Lift),
   dan Gedung Parkir Samping yang bisa dilebarkan & ditingkatkan!
   ========================================================================== */

(function (global) {
  'use strict';

  const D = global.BM_DATA;
  const L = global.BM_LAYOUT;

  class TowerRenderer {
    constructor(canvas, sim) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.sim = sim;

      this.cam = {
        x: 165,
        y: -120,
        targetX: 165,
        targetY: -120,
        zoom: 0.88,
        targetZoom: 0.88,
      };

      this.width = 1;
      this.height = 1;
      this.dpr = 1;
      this.time = 0;

      this.hoverTarget = null;
      this.hitBoxes = [];

      this.stars = Array.from({ length: 70 }, () => ({
        x: Math.random(),
        y: Math.random() * 0.68,
        r: 0.8 + Math.random() * 1.6,
        tw: Math.random() * Math.PI * 2,
      }));
      this.skyline = Array.from({ length: 34 }, (_, i) => ({
        x: -1400 + i * 145,
        w: 95 + ((i * 37) % 60),
        h: 160 + ((i * 91) % 340),
        lit: (i * 19) % 3 !== 0,
      }));

      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(320, rect.width);
      this.height = Math.max(240, rect.height);
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);

      const idealZoom = Math.min(0.95, Math.max(0.42, (this.width - 70) / 1160));
      if (this.time === 0) {
        this.cam.zoom = idealZoom;
        this.cam.targetZoom = idealZoom;
        this.cam.x = 165;
        this.cam.targetX = 165;
        this.cam.y = -110;
        this.cam.targetY = -110;
      }
    }

    screenToWorld(sx, sy) {
      return {
        x: (sx - this.width * 0.5) / this.cam.zoom + this.cam.x,
        y: (sy - this.height * 0.62) / this.cam.zoom + this.cam.y,
      };
    }

    focusFloor(floorNum) {
      const geo = this.sim.getGeo();
      const clamped = Math.max(1, Math.min(D.MAX_FLOORS, floorNum));
      this.cam.targetY = -(clamped - 1) * L.FLOOR_H - L.FLOOR_H * 0.55;
      const fl = this.sim.getFloor(clamped);
      let minLX = geo.rightX;
      let maxRX = geo.rightX;
      if (fl && fl.unlocked) {
        for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
          if (fl.wings[w]) {
            minLX = Math.min(minLX, geo.wingLefts[w]);
            maxRX = Math.max(maxRX, geo.wingRights[w]);
          }
        }
      }
      if (maxRX <= minLX) { minLX = geo.wingLefts[0]; maxRX = geo.wingRights[0]; }
      if (clamped === 1) {
        this.cam.targetX = (minLX + geo.parkX + geo.parkW * 0.65) * 0.5;
      } else {
        this.cam.targetX = (minLX + maxRX) * 0.5;
      }
    }

    focusParking() {
      const geo = this.sim.getGeo();
      this.cam.targetY = -Math.max(60, geo.parkDecks * L.PARK_DECK_H * 0.35);
      this.cam.targetX = geo.parkX + geo.parkW * 0.45;
    }

    zoomBy(delta) {
      this.cam.targetZoom = Math.max(0.28, Math.min(1.45, this.cam.targetZoom + delta));
    }

    panBy(dx, dy) {
      this.cam.targetX -= dx / this.cam.zoom;
      this.cam.targetY -= dy / this.cam.zoom;
      this.clampCamera();
    }

    clampCamera() {
      const geo = this.sim.getGeo();
      const topLimit = -(this.sim.state.maxBuiltFloor + 1.6) * L.FLOOR_H;
      this.cam.targetX = Math.max(geo.leftX - 180, Math.min(geo.parkX + geo.parkW + 140, this.cam.targetX));
      this.cam.targetY = Math.max(topLimit, Math.min(70, this.cam.targetY));
    }

    hitTest(sx, sy) {
      const pt = this.screenToWorld(sx, sy);
      for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
        const hb = this.hitBoxes[i];
        if (pt.x >= hb.x && pt.x <= hb.x + hb.w && pt.y >= hb.y && pt.y <= hb.y + hb.h) {
          return hb;
        }
      }
      return null;
    }

    getDayFactor() {
      const t = this.sim.state.dayTime;
      const sunH = Math.sin((t - 0.25) * Math.PI * 2);
      const nightAmount = Math.max(0, Math.min(1, (-sunH - 0.05) * 1.35));
      const duskAmount = Math.max(0, Math.min(1, 1 - Math.abs(sunH) * 2.8));
      return { sunH, nightAmount, duskAmount, t };
    }

    render(dt) {
      this.time += dt;
      this.clampCamera();
      const lerpAmt = Math.min(1, dt * 8.5);
      this.cam.x += (this.cam.targetX - this.cam.x) * lerpAmt;
      this.cam.y += (this.cam.targetY - this.cam.y) * lerpAmt;
      this.cam.zoom += (this.cam.targetZoom - this.cam.zoom) * lerpAmt;

      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      this.hitBoxes = [];
      const skyInfo = this.getDayFactor();
      const geo = this.sim.getGeo();

      this.drawSky(ctx, skyInfo);

      ctx.save();
      ctx.translate(this.width * 0.5, this.height * 0.62);
      ctx.scale(this.cam.zoom, this.cam.zoom);
      ctx.translate(-this.cam.x, -this.cam.y);

      const topWorldY = this.screenToWorld(0, -140).y;
      const botWorldY = this.screenToWorld(0, this.height + 140).y;
      const minVisFloor = Math.max(1, Math.floor(-botWorldY / L.FLOOR_H) - 1);
      const maxVisFloor = Math.min(this.sim.state.maxBuiltFloor, Math.ceil(-topWorldY / L.FLOOR_H) + 1);

      this.drawSkyline(ctx, skyInfo);
      this.drawGroundStreet(ctx, skyInfo, geo);
      this.drawParkingLot(ctx, skyInfo, geo);
      this.drawTowerFrameBase(ctx, minVisFloor, maxVisFloor, skyInfo, geo);

      for (let f = minVisFloor; f <= maxVisFloor; f++) {
        this.drawFloor(ctx, f, skyInfo, geo);
      }

      this.drawElevatorShafts(ctx, minVisFloor, maxVisFloor, geo);
      this.drawVisitors(ctx, minVisFloor, maxVisFloor, geo);

      if (maxVisFloor >= this.sim.state.maxBuiltFloor - 1 || topWorldY < -(this.sim.state.maxBuiltFloor * L.FLOOR_H) + 200) {
        this.drawRoofAndCrane(ctx, geo);
      }

      this.drawBonusCoins(ctx);
      this.drawParticles(ctx);
      this.drawFloatingTexts(ctx);

      ctx.restore();
      ctx.restore();
    }

    drawSky(ctx, skyInfo) {
      const { nightAmount, duskAmount, sunH, t } = skyInfo;
      const altRatio = Math.min(1, Math.max(0, -this.cam.y / (150 * L.FLOOR_H)));

      let topCol = [78, 163, 240];
      let botCol = [212, 238, 255];

      if (duskAmount > 0.01) {
        topCol = [
          topCol[0] * (1 - duskAmount) + 92 * duskAmount,
          topCol[1] * (1 - duskAmount) + 84 * duskAmount,
          topCol[2] * (1 - duskAmount) + 165 * duskAmount,
        ];
        botCol = [
          botCol[0] * (1 - duskAmount) + 253 * duskAmount,
          botCol[1] * (1 - duskAmount) + 186 * duskAmount,
          botCol[2] * (1 - duskAmount) + 138 * duskAmount,
        ];
      }
      if (nightAmount > 0.01) {
        topCol = [
          topCol[0] * (1 - nightAmount) + 13 * nightAmount,
          topCol[1] * (1 - nightAmount) + 20 * nightAmount,
          topCol[2] * (1 - nightAmount) + 48 * nightAmount,
        ];
        botCol = [
          botCol[0] * (1 - nightAmount) + 34 * nightAmount,
          botCol[1] * (1 - nightAmount) + 52 * nightAmount,
          botCol[2] * (1 - nightAmount) + 96 * nightAmount,
        ];
      }

      topCol = [topCol[0] * (1 - altRatio * 0.45), topCol[1] * (1 - altRatio * 0.4), topCol[2] * (1 - altRatio * 0.25)];
      const grad = ctx.createLinearGradient(0, 0, 0, this.height);
      grad.addColorStop(0, `rgb(${Math.round(topCol[0])},${Math.round(topCol[1])},${Math.round(topCol[2])})`);
      grad.addColorStop(1, `rgb(${Math.round(botCol[0])},${Math.round(botCol[1])},${Math.round(botCol[2])})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);

      const starAlpha = Math.max(nightAmount, altRatio * 0.75);
      if (starAlpha > 0.05) {
        for (const s of this.stars) {
          const twinkle = 0.55 + 0.45 * Math.sin(this.time * 2.2 + s.tw);
          ctx.fillStyle = `rgba(255,252,235,${starAlpha * twinkle * 0.85})`;
          ctx.beginPath();
          ctx.arc(s.x * this.width, s.y * this.height, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const arcAngle = (t - 0.25) * Math.PI * 2;
      const sx = this.width * (0.5 - Math.cos(arcAngle) * 0.38);
      const sy = this.height * (0.48 - Math.sin(arcAngle) * 0.36);
      if (sunH > -0.15) {
        const sunGlow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 72);
        sunGlow.addColorStop(0, 'rgba(255,248,200,0.95)');
        sunGlow.addColorStop(0.35, 'rgba(255,224,130,0.45)');
        sunGlow.addColorStop(1, 'rgba(255,224,130,0)');
        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(sx, sy, 72, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(sx, sy, 22, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const mx = this.width * (0.5 + Math.cos(arcAngle) * 0.38);
        const my = this.height * (0.48 + Math.sin(arcAngle) * 0.34);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(mx, my, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgb(${Math.round(topCol[0])},${Math.round(topCol[1])},${Math.round(topCol[2])})`;
        ctx.beginPath();
        ctx.arc(mx + 6, my - 4, 15, 0, Math.PI * 2);
        ctx.fill();
      }

      const cloudAlpha = 0.85 - nightAmount * 0.55;
      ctx.fillStyle = `rgba(255,255,255,${cloudAlpha})`;
      for (let i = 0; i < 6; i++) {
        const cw = 90 + (i % 3) * 40;
        const ch = 22 + (i % 2) * 10;
        const cx = ((i * 290 + this.time * (8 + i * 2.5)) % (this.width + cw * 2)) - cw;
        const cy = 62 + ((i * 67) % Math.max(120, this.height * 0.38));
        ctx.beginPath();
        ctx.roundRect(cx, cy, cw, ch, ch * 0.5);
        ctx.arc(cx + cw * 0.32, cy, ch * 0.65, 0, Math.PI * 2);
        ctx.arc(cx + cw * 0.64, cy - 3, ch * 0.78, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawSkyline(ctx, skyInfo) {
      if (this.cam.y < -900) return;
      ctx.save();
      ctx.globalAlpha = Math.max(0.18, 0.45 - skyInfo.nightAmount * 0.1);
      const bColor = skyInfo.nightAmount > 0.4 ? '#1e293b' : '#94a3b8';
      for (const b of this.skyline) {
        ctx.fillStyle = bColor;
        ctx.fillRect(b.x, -b.h, b.w, b.h + 40);
        if (skyInfo.nightAmount > 0.35 && b.lit) {
          ctx.fillStyle = 'rgba(253,224,71,0.5)';
          for (let wy = -b.h + 18; wy < -24; wy += 24) {
            for (let wx = b.x + 12; wx < b.x + b.w - 16; wx += 18) {
              if (((wx + wy) % 5) !== 0) ctx.fillRect(wx, wy, 8, 12);
            }
          }
        }
      }
      ctx.restore();
    }

    drawGroundStreet(ctx, skyInfo, geo) {
      const roadLeft = geo.leftX - 1500;
      const roadW = geo.towerW + geo.parkW + 3200;

      ctx.fillStyle = skyInfo.nightAmount > 0.5 ? '#14532d' : '#86efac';
      ctx.fillRect(roadLeft, -10, roadW, 14);
      ctx.fillStyle = skyInfo.nightAmount > 0.5 ? '#64748b' : '#e2e8f0';
      ctx.fillRect(roadLeft, 0, roadW, 18);
      ctx.fillStyle = skyInfo.nightAmount > 0.5 ? '#475569' : '#cbd5e1';
      ctx.fillRect(roadLeft, 16, roadW, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(roadLeft, 20, roadW, 62);
      ctx.fillStyle = '#f8fafc';
      for (let x = roadLeft + 40; x < roadLeft + roadW - 40; x += 68) {
        ctx.fillRect(x, 48, 34, 4);
      }
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(roadLeft, 82, roadW, 160);

      // Decorative trees outside left & far right
      const treePositions = [geo.leftX - 75, geo.leftX - 190, geo.parkX + geo.parkW + 65, geo.parkX + geo.parkW + 195];
      for (const tx of treePositions) {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(tx - 4, -24, 8, 26);
        ctx.fillStyle = skyInfo.nightAmount > 0.5 ? '#15803d' : '#22c55e';
        ctx.beginPath();
        ctx.arc(tx, -34, 22, 0, Math.PI * 2);
        ctx.arc(tx - 12, -26, 15, 0, Math.PI * 2);
        ctx.arc(tx + 12, -26, 15, 0, Math.PI * 2);
        ctx.fill();
      }

      // Street lamps
      const lampXs = [geo.leftX - 24, geo.rightX + 20, geo.parkX + geo.parkW + 24];
      for (const lx of lampXs) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(lx - 2, -64, 4, 66);
        ctx.fillRect(lx - 2, -64, 12, 3);
        ctx.fillStyle = skyInfo.nightAmount > 0.25 ? '#fef08a' : '#e2e8f0';
        ctx.beginPath();
        ctx.arc(lx + 9, -59, 4, 0, Math.PI * 2);
        ctx.fill();
        if (skyInfo.nightAmount > 0.25) {
          const glow = ctx.createRadialGradient(lx + 9, -59, 2, lx + 9, -59, 46);
          glow.addColorStop(0, `rgba(254,240,138,${0.48 * skyInfo.nightAmount})`);
          glow.addColorStop(1, 'rgba(254,240,138,0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(lx + 9, -59, 46, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    drawParkingLot(ctx, skyInfo, geo) {
      const px = geo.parkX;
      const pw = geo.parkW;
      const dh = L.PARK_DECK_H;
      const totalH = geo.parkDecks * dh;

      // Ground driveway connecting tower right edge to parking
      ctx.fillStyle = '#475569';
      ctx.fillRect(geo.rightX, -6, L.PARK_GAP + 2, 26);
      ctx.fillStyle = '#f8fafc';
      for (let zx = geo.rightX + 8; zx < px - 4; zx += 8) {
        ctx.fillRect(zx, 1, 4, 14);
      }

      // Shadow
      ctx.fillStyle = 'rgba(15,23,42,0.18)';
      ctx.fillRect(px + 8, -totalH - 6, pw, totalH + 6);

      // Multi-level parking decks
      for (let d = 0; d < geo.parkDecks; d++) {
        const yBot = -d * dh;
        const yTop = yBot - dh;
        ctx.fillStyle = d === 0 ? '#475569' : '#334155';
        ctx.fillRect(px, yTop, pw, dh);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(px, yBot - 10, pw, 10);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(px + 4, yBot - 18, pw - 8, 8);

        const usableW = pw - 44;
        const bayW = usableW / geo.parkBays;
        ctx.fillStyle = '#facc15';
        for (let b = 0; b <= geo.parkBays; b++) {
          ctx.fillRect(px + 22 + b * bayW - 1.5, yBot - 22, 3, 18);
        }

        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(px, yTop, 10, dh);
        ctx.fillRect(px + pw - 10, yTop, 10, dh);
        for (let lx = px + 50; lx < px + pw - 30; lx += 82) {
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(lx - 14, yTop + 10, 28, 3);
        }

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`P${d + 1}`, px + 14, yTop + 21);
      }

      const roofY = -totalH;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px - 4, roofY - 12, pw + 8, 12);

      const signW = Math.min(220, pw - 20);
      const signX = px + pw * 0.5 - signW * 0.5;
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.roundRect(signX, roofY - 40, signW, 28, 8);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🅿️ PARKIR ${geo.parkBays}×${geo.parkDecks} (${geo.parkBays * geo.parkDecks})`, px + pw * 0.5, roofY - 22);

      // Booth + Boom gate
      const boothX = px + pw - 24;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(boothX, -38, 22, 38);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(boothX - 3, -44, 28, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(boothX + 4, -30, 14, 12);

      ctx.save();
      ctx.translate(boothX + 2, -20);
      ctx.rotate(-this.sim.parkingGate * (Math.PI * 0.42));
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-38, -2.5, 38, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-30, -2.5, 7, 5);
      ctx.fillRect(-16, -2.5, 7, 5);
      ctx.restore();

      for (const c of this.sim.cars) this.drawCar(ctx, c, skyInfo);

      // Base parking hitbox pushed BEFORE collect badge so badge has higher priority
      this.hitBoxes.push({ type: 'parking', x: px, y: roofY - 42, w: pw, h: totalH + 42 });

      const pCash = Math.floor(this.sim.state.parkingCash);
      if (pCash > 0) {
        const pulse = 1 + Math.sin(this.time * 5.5) * 0.06;
        ctx.save();
        ctx.translate(px + pw * 0.5, roofY - 64);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.roundRect(-72, -16, 144, 30, 15);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`💰 Ambil ${D.formatMoney(pCash)}`, 0, 4);
        ctx.restore();

        this.hitBoxes.push({
          type: 'parkingCollect',
          x: px + pw * 0.5 - 78,
          y: roofY - 82,
          w: 156,
          h: 36,
        });
      }
    }

    drawCar(ctx, c, skyInfo) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.facing, 1);
      const w = c.isVip ? 50 : (c.style === 'suv' ? 40 : 36);
      const h = c.style === 'suv' ? 17 : 14;

      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 6, w * 0.48, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (skyInfo.nightAmount > 0.25 || c.state !== 'parked') {
        ctx.fillStyle = 'rgba(254,240,138,0.22)';
        ctx.beginPath();
        ctx.moveTo(w * 0.45, -2);
        ctx.lineTo(w * 0.45 + 32, -10);
        ctx.lineTo(w * 0.45 + 32, 8);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -h * 0.55, w, h * 0.72, 4);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-w * 0.34, -h, w * 0.62, h * 0.58, [5, 5, 1, 1]);
      ctx.fill();

      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.roundRect(-w * 0.27, -h + 2.5, w * 0.48, h * 0.4, 2);
      ctx.fill();
      if (c.isVip) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-w * 0.46, -h * 0.28, w * 0.92, 2);
      }

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-w * 0.3, 4, 4.3, 0, Math.PI * 2);
      ctx.arc(w * 0.3, 4, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(-w * 0.3, 4, 1.8, 0, Math.PI * 2);
      ctx.arc(w * 0.3, 4, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(w * 0.46, -h * 0.35, 3, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-w * 0.49, -h * 0.35, 2.5, 4);
      ctx.restore();
    }

    drawTowerFrameBase(ctx, minF, maxF, skyInfo, geo) {
      // Only draw lobby nameplate centered on Floor 1's actual unlocked wings!
      if (minF === 1) {
        const fl1 = this.sim.getFloor(1);
        let minLX = geo.rightX;
        let maxRX = geo.rightX;
        if (fl1) {
          for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
            if (fl1.wings[w]) {
              minLX = Math.min(minLX, geo.wingLefts[w]);
              maxRX = Math.max(maxRX, geo.wingRights[w]);
            }
          }
        }
        const cx = (minLX + maxRX) * 0.5;
        const towerName = global.BM_AUTH?.user?.towerName || 'BOS MENARA';
        const plaqueW = Math.min(340, Math.max(176, towerName.length * 9 + 44));
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(cx - plaqueW * 0.5, -2, plaqueW, 17, 5);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 9.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`★ ${towerName.toUpperCase()} ★`, cx, 10);
      }
    }

    drawFloor(ctx, floorNum, skyInfo, geo) {
      const floor = this.sim.getFloor(floorNum);
      if (!floor || !floor.unlocked) return;
      const yBot = -(floorNum - 1) * L.FLOOR_H;
      const yTop = yBot - L.FLOOR_H;
      const innerH = L.FLOOR_H - L.SLAB_H;
      const theme = D.getFloorTheme(floorNum);

      // Find leftmost unlocked wing on this floor for floor number plaque
      let leftmostX = geo.rightX;
      for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
        if (floor.wings[w]) leftmostX = Math.min(leftmostX, geo.wingLefts[w]);
      }

      // Draw ONLY unlocked wings on this floor!
      for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
        if (!floor.wings[w]) continue;
        const wl = geo.wingLefts[w];

        // Drop shadow & thick exterior wing frame
        ctx.fillStyle = 'rgba(15,23,42,0.14)';
        ctx.fillRect(wl + 6, yTop, L.WING_W, L.FLOOR_H + 2);
        ctx.fillStyle = skyInfo.nightAmount > 0.5 ? '#1e293b' : '#cbd5e1';
        ctx.fillRect(wl - 3, yTop, L.WING_W + 6, L.FLOOR_H);

        // Floor slab
        ctx.fillStyle = skyInfo.nightAmount > 0.5 ? '#334155' : theme.trim;
        ctx.fillRect(wl - 2, yBot - L.SLAB_H, L.WING_W + 4, L.SLAB_H);
        ctx.fillStyle = skyInfo.nightAmount > 0.5 ? '#0f172a' : '#94a3b8';
        ctx.fillRect(wl - 2, yBot - 2, L.WING_W + 4, 2);

        // 4 ruko slots inside wing `w`
        for (let r = 0; r < D.RUKO_PER_WING; r++) {
          const s = w * D.RUKO_PER_WING + r;
          const sx = geo.slotLefts[s];
          const slot = floor.slots[s];
          const isHovered = this.hoverTarget?.type === 'slot' && this.hoverTarget.floor === floorNum && this.hoverTarget.slot === s;
          if (slot) {
            this.drawOccupiedStand(ctx, sx, yTop, L.SLOT_W, innerH, slot, floorNum, skyInfo, isHovered);
          } else {
            this.drawEmptySlot(ctx, sx, yTop, L.SLOT_W, innerH, floorNum, s, skyInfo, isHovered);
          }
          ctx.fillStyle = skyInfo.nightAmount > 0.5 ? '#475569' : '#94a3b8';
          ctx.fillRect(sx, yTop, 3, innerH);
          ctx.fillRect(sx + L.SLOT_W - 3, yTop, 3, innerH);

          this.hitBoxes.push({ type: 'slot', floor: floorNum, slot: s, x: sx, y: yTop, w: L.SLOT_W, h: innerH });
        }

        // 1 Transit Core (Tangga / Eskalator / Lift) for this wing
        this.drawTransitCore(ctx, floor, w, geo.coreLefts[w], yTop, innerH, skyInfo);

        // Subtle roof/ceiling trim for this wing (if no wing directly above)
        const above = this.sim.getFloor(floorNum + 1);
        ctx.fillStyle = (!above || !above.wings[w]) ? '#0f172a' : (skyInfo.nightAmount > 0.5 ? '#0f172a' : '#cbd5e1');
        ctx.fillRect(wl - 3, yTop, L.WING_W + 6, (!above || !above.wings[w]) ? 5 : 3);
      }

      // Draw clickable dashed ghost expansion buttons for available wings on THIS floor!
      const availWings = this.sim.getAvailableWingsForFloor(floorNum);
      for (const w of availWings) {
        const wl = geo.wingLefts[w];
        const cost = D.getWingExpandCost(floorNum, w);
        const canAfford = this.sim.state.cash >= cost;
        const hovered = this.hoverTarget?.type === 'expandWing' && this.hoverTarget.floor === floorNum && this.hoverTarget.wingIdx === w;

        // Compact clickable badge near inner edge of the empty wing slot (left of Wing 0 -> on right edge of Wing 1!)
        const bx = w === 0 ? wl + 18 : geo.wingRights[w] - 196;
        const by = yTop + 20;
        const bw = 178;
        const bh = 46;

        ctx.save();
        ctx.fillStyle = canAfford ? (hovered ? 'rgba(245,158,11,0.92)' : 'rgba(2,132,199,0.88)') : 'rgba(51,65,85,0.78)';
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 11);
        ctx.fill();
        ctx.strokeStyle = canAfford ? '#bae6fd' : '#94a3b8';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 10.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`＋ Blok ${D.WING_NAMES[w]} LT ${floorNum}`, bx + bw * 0.5, by + 18);
        ctx.font = '600 9.5px system-ui, sans-serif';
        ctx.fillStyle = canAfford ? '#fef08a' : '#cbd5e1';
        ctx.fillText(`4 Ruko + 1 Tangga · ${D.formatMoney(cost)}`, bx + bw * 0.5, by + 35);
        ctx.restore();

        this.hitBoxes.push({ type: 'expandWing', floor: floorNum, wingIdx: w, x: bx, y: by, w: bw, h: bh });
      }

      // Floor badge anchored neatly on the LEFT of this floor's leftmost unlocked wing
      const isMilestone = D.MILESTONES.some((m) => m.floor === floorNum);
      ctx.fillStyle = isMilestone ? '#d97706' : '#0f172a';
      ctx.beginPath();
      ctx.roundRect(leftmostX - 49, yTop + 16, 40, 24, 6);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`LT ${floorNum}`, leftmostX - 29, yTop + 32);
    }

    drawEmptySlot(ctx, x, y, w, h, floorNum, slotIdx, skyInfo, isHovered) {
      ctx.fillStyle = isHovered
        ? (skyInfo.nightAmount > 0.5 ? '#334155' : '#fef3c7')
        : (skyInfo.nightAmount > 0.5 ? '#1f2937' : '#f8fafc');
      ctx.fillRect(x, y, w, h);
      ctx.save();
      ctx.strokeStyle = isHovered ? '#f59e0b' : (skyInfo.nightAmount > 0.5 ? '#475569' : '#cbd5e1');
      ctx.lineWidth = isHovered ? 2 : 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(x + 7, y + 8, w - 14, h - 16);
      ctx.restore();
      ctx.fillStyle = isHovered ? '#d97706' : (skyInfo.nightAmount > 0.5 ? '#94a3b8' : '#64748b');
      ctx.font = '700 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`＋ Ruko ${D.getSlotLabel(floorNum, slotIdx)}`, x + w * 0.5, y + h * 0.45);
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.fillText('Klik untuk isi stand', x + w * 0.5, y + h * 0.65);
    }

    drawOccupiedStand(ctx, x, y, w, h, slot, floorNum, skyInfo, isHovered) {
      const def = D.STAND_MAP[slot.standId];
      if (!def) return;
      ctx.fillStyle = def.wallColor;
      ctx.fillRect(x, y, w, h);
      if (skyInfo.nightAmount > 0.2) {
        const g = ctx.createRadialGradient(x + w * 0.5, y + h * 0.25, 4, x + w * 0.5, y + h * 0.5, w * 0.7);
        g.addColorStop(0, `rgba(255,244,200,${0.25 * skyInfo.nightAmount})`);
        g.addColorStop(1, 'rgba(255,244,200,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
      }
      this.drawStandInterior(ctx, x, y, w, h, def);

      ctx.fillStyle = def.accentColor;
      ctx.fillRect(x + 4, y + 3, w - 8, 17);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 9.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${def.icon} ${def.name}`, x + 8, y + 15);
      ctx.fillStyle = '#fde047';
      ctx.font = '700 8.5px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('★'.repeat(slot.level), x + w - 7, y + 15);
      if (isHovered) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      }
    }

    drawStandInterior(ctx, x, y, w, h, def) {
      const floorY = y + h;
      switch (def.id) {
        case 'foodcourt': {
          for (let i = 0; i < 6; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#ffffff';
            ctx.fillRect(x + 8 + i * 10, y + 26, 10, 8);
          }
          ctx.fillStyle = '#92400e';
          ctx.fillRect(x + 10, floorY - 22, 58, 22);
          ctx.fillStyle = '#fde68a';
          ctx.beginPath(); ctx.arc(x + 34, floorY - 24, 5, 0, Math.PI); ctx.fill();
          ctx.fillStyle = '#b45309';
          ctx.fillRect(x + 86, floorY - 18, 32, 4);
          ctx.fillRect(x + 100, floorY - 14, 4, 14);
          ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5;
          const sOff = (this.time * 12) % 8;
          ctx.beginPath(); ctx.moveTo(x + 34, floorY - 28 - sOff); ctx.lineTo(x + 36, floorY - 35 - sOff); ctx.stroke();
          break;
        }
        case 'cafe': {
          ctx.fillStyle = '#1f2937'; ctx.fillRect(x + 14, y + 26, 44, 20);
          ctx.fillStyle = '#fde68a'; ctx.fillRect(x + 19, y + 31, 26, 2); ctx.fillRect(x + 19, y + 37, 20, 2);
          ctx.fillStyle = '#78350f'; ctx.fillRect(x + 10, floorY - 24, 54, 24);
          ctx.fillStyle = '#94a3b8'; ctx.fillRect(x + 20, floorY - 38, 15, 14);
          ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x + 98, y + 20); ctx.lineTo(x + 98, y + 36); ctx.stroke();
          ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(x + 98, y + 38, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#92400e'; ctx.fillRect(x + 82, floorY - 20, 32, 4); ctx.fillRect(x + 97, floorY - 16, 3, 16);
          break;
        }
        case 'buku': {
          const cols = ['#ef4444', '#3b82f6', '#eab308', '#10b981', '#8b5cf6', '#f97316'];
          for (let sx = 10; sx <= 90; sx += 40) {
            ctx.fillStyle = '#78350f'; ctx.fillRect(x + sx, y + 25, 32, floorY - y - 25);
            for (let row = 0; row < 3; row++) {
              const ry = y + 30 + row * 18;
              ctx.fillStyle = '#451a03'; ctx.fillRect(x + sx + 2, ry + 11, 28, 3);
              for (let b = 0; b < 5; b++) {
                ctx.fillStyle = cols[(b + row + sx) % cols.length];
                ctx.fillRect(x + sx + 3 + b * 5.5, ry + (b % 2), 4, 11 - (b % 2));
              }
            }
          }
          break;
        }
        case 'atk': {
          ctx.fillStyle = '#fde68a'; ctx.fillRect(x + 10, y + 26, 66, 30);
          const cols = ['#ef4444', '#3b82f6', '#10b981', '#ec4899', '#8b5cf6'];
          for (let i = 0; i < 9; i++) {
            ctx.fillStyle = cols[i % cols.length];
            ctx.fillRect(x + 14 + i * 6.5, y + 30 + (i % 2) * 10, 4, 12);
          }
          ctx.fillStyle = '#d97706'; ctx.fillRect(x + 86, floorY - 22, 38, 22);
          ctx.fillStyle = '#f8fafc'; ctx.fillRect(x + 92, floorY - 27, 16, 5);
          break;
        }
        case 'baju': {
          ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x + 12, y + 40); ctx.lineTo(x + 64, y + 40); ctx.stroke();
          ['#ec4899', '#a855f7', '#38bdf8', '#f43f5e'].forEach((col, i) => {
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.moveTo(x + 19 + i * 12, y + 42); ctx.lineTo(x + 13 + i * 12, y + 66); ctx.lineTo(x + 25 + i * 12, y + 66); ctx.closePath(); ctx.fill();
          });
          ctx.fillStyle = '#f59e0b'; ctx.fillRect(x + 92, y + 28, 26, 52);
          ctx.fillStyle = '#e0f2fe'; ctx.fillRect(x + 96, y + 32, 18, 44);
          break;
        }
        case 'wfh':
        case 'kantor': {
          ctx.fillStyle = '#bae6fd'; ctx.fillRect(x + 14, y + 25, w - 28, 22);
          ctx.fillStyle = def.id === 'wfh' ? '#d97706' : '#64748b';
          ctx.fillRect(x + 14, floorY - 22, 44, 5); ctx.fillRect(x + 76, floorY - 22, 44, 5);
          ctx.fillStyle = '#0f172a'; ctx.fillRect(x + 24, floorY - 36, 17, 12); ctx.fillRect(x + 88, floorY - 36, 17, 12);
          ctx.fillStyle = '#38bdf8'; ctx.fillRect(x + 26, floorY - 34, 13, 8); ctx.fillRect(x + 90, floorY - 34, 13, 8);
          ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.arc(x + 68, floorY - 18, 7, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'perhiasan':
        case 'penthouse': {
          for (let i = 0; i < 3; i++) {
            const px = x + 16 + i * 38;
            ctx.fillStyle = def.id === 'penthouse' ? '#854d0e' : '#5b21b6';
            ctx.fillRect(px, floorY - 24, 24, 24);
            ctx.fillStyle = 'rgba(224,242,254,0.65)'; ctx.fillRect(px, floorY - 38, 24, 14);
            const tw = 0.6 + 0.4 * Math.sin(this.time * 4 + i * 2);
            ctx.fillStyle = def.id === 'penthouse' ? `rgba(250,204,21,${tw})` : `rgba(196,181,253,${tw})`;
            ctx.beginPath(); ctx.arc(px + 12, floorY - 31, 4.5, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(x + w * 0.5, y + 29, 7, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'minimarket': {
          ctx.fillStyle = '#bae6fd'; ctx.fillRect(x + 92, y + 25, 34, 48);
          ctx.fillStyle = '#0284c7'; ctx.fillRect(x + 94, y + 28, 30, 4);
          for (let s = 0; s < 2; s++) {
            ctx.fillStyle = '#e2e8f0'; ctx.fillRect(x + 12 + s * 36, y + 32, 28, floorY - y - 32);
            for (let r = 0; r < 3; r++) {
              ctx.fillStyle = r % 2 === 0 ? '#10b981' : '#f59e0b';
              ctx.fillRect(x + 15 + s * 36, y + 36 + r * 14, 22, 6);
            }
          }
          break;
        }
        case 'game': {
          ctx.fillStyle = '#1e1b4b'; ctx.fillRect(x + 4, y + 20, w - 8, h - 20);
          ['#f43f5e', '#38bdf8', '#a855f7', '#4ade80'].forEach((nc, i) => {
            const ax = x + 12 + i * 29;
            ctx.fillStyle = '#312e81'; ctx.fillRect(ax, floorY - 46, 20, 46);
            ctx.fillStyle = nc; ctx.fillRect(ax + 2.5, floorY - 40, 15, 13);
          });
          break;
        }
        case 'bioskop': {
          ctx.fillStyle = '#1f2937'; ctx.fillRect(x + 4, y + 20, w - 8, h - 20);
          ctx.fillStyle = `rgba(186,230,253,${0.75 + 0.25 * Math.sin(this.time * 6)})`;
          ctx.fillRect(x + 16, y + 26, w - 32, 22);
          ctx.fillStyle = '#b91c1c';
          for (let i = 0; i < 4; i++) ctx.fillRect(x + 14 + i * 27, floorY - 18, 22, 16);
          break;
        }
        default: {
          ctx.fillStyle = def.color; ctx.globalAlpha = 0.16; ctx.fillRect(x + 10, y + 26, w - 20, 24);
          ctx.globalAlpha = 1; ctx.fillStyle = def.accentColor;
          ctx.fillRect(x + 16, floorY - 22, 40, 22); ctx.fillRect(x + 76, floorY - 26, 42, 26);
          ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(x + 98, y + 34, 5, 0, Math.PI * 2); ctx.fill();
          break;
        }
      }
    }

    drawTransitCore(ctx, floor, coreIdx, coreLeft, yTop, innerH, skyInfo) {
      const core = floor.cores[coreIdx] || { escalator: false, lift: false };
      const yBot = yTop + innerH;

      ctx.fillStyle = skyInfo.nightAmount > 0.5 ? '#1e293b' : '#e2e8f0';
      ctx.fillRect(coreLeft, yTop, L.CORE_W, innerH);

      // 1) STAIRS (Tangga) — default!
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
      const sx0 = coreLeft + 6;
      const sx1 = coreLeft + 42;
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const px = sx0 + ((sx1 - sx0) * i) / 6;
        const py = yBot - (innerH * i) / 6;
        if (i === 0) ctx.moveTo(px, py);
        else { ctx.lineTo(px, py + innerH / 6); ctx.lineTo(px, py); }
      }
      ctx.stroke();
      ctx.fillStyle = '#475569'; ctx.font = '700 7.5px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`TANGGA ${coreIdx + 1}`, coreLeft + 24, yTop + 12);

      // 2) ESCALATOR
      const escLeft = coreLeft + 48;
      const escW = 50;
      if (core.escalator) {
        ctx.fillStyle = '#0f172a'; ctx.fillRect(escLeft + 3, yTop + 14, escW - 6, innerH - 14);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(escLeft + 8, yBot - 2); ctx.lineTo(escLeft + escW - 8, yTop + 14); ctx.stroke();
        const offset = (this.time * 28) % 14;
        ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 2;
        for (let t = offset; t < innerH - 18; t += 14) {
          const frac = t / (innerH - 16);
          const cx = escLeft + 8 + frac * (escW - 16);
          ctx.beginPath(); ctx.moveTo(cx - 5, yBot - t); ctx.lineTo(cx + 5, yBot - t); ctx.stroke();
        }
        ctx.fillStyle = '#0284c7'; ctx.font = '700 7.5px system-ui, sans-serif';
        ctx.fillText('ESKALATOR', escLeft + escW * 0.5, yTop + 11);
      } else {
        const hovered = this.hoverTarget?.type === 'escalator' && this.hoverTarget.floor === floor.num && this.hoverTarget.coreIdx === coreIdx;
        ctx.fillStyle = hovered ? '#0ea5e9' : '#cbd5e1';
        ctx.beginPath(); ctx.roundRect(escLeft + 4, yTop + 20, escW - 8, innerH - 36, 6); ctx.fill();
        ctx.fillStyle = hovered ? '#ffffff' : '#334155'; ctx.font = '800 8px system-ui, sans-serif';
        ctx.fillText('+ESK', escLeft + escW * 0.5, yTop + 44);
        ctx.font = '600 7px system-ui, sans-serif';
        ctx.fillText(D.formatMoney(D.getEscalatorCost(floor.num, coreIdx)), escLeft + escW * 0.5, yTop + 56);
      }
      this.hitBoxes.push({ type: 'escalator', floor: floor.num, coreIdx, x: escLeft, y: yTop, w: escW, h: innerH });

      // 3) LIFT
      const liftLeft = coreLeft + 98;
      const liftW = 48;
      if (core.lift) {
        ctx.fillStyle = '#1e1b4b'; ctx.fillRect(liftLeft + 4, yTop + 14, liftW - 8, innerH - 14);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(liftLeft + 7, yTop + 18, 16, innerH - 20);
        ctx.fillRect(liftLeft + 25, yTop + 18, 16, innerH - 20);
        ctx.fillStyle = '#a855f7'; ctx.font = '700 7.5px system-ui, sans-serif';
        ctx.fillText('LIFT', liftLeft + liftW * 0.5, yTop + 11);
      } else {
        const hovered = this.hoverTarget?.type === 'lift' && this.hoverTarget.floor === floor.num && this.hoverTarget.coreIdx === coreIdx;
        ctx.fillStyle = hovered ? '#8b5cf6' : '#cbd5e1';
        ctx.beginPath(); ctx.roundRect(liftLeft + 4, yTop + 20, liftW - 8, innerH - 36, 6); ctx.fill();
        ctx.fillStyle = hovered ? '#ffffff' : '#334155'; ctx.font = '800 8px system-ui, sans-serif';
        ctx.fillText('+LIFT', liftLeft + liftW * 0.5, yTop + 44);
        ctx.font = '600 7px system-ui, sans-serif';
        ctx.fillText(D.formatMoney(D.getLiftCost(floor.num, coreIdx)), liftLeft + liftW * 0.5, yTop + 56);
      }
      this.hitBoxes.push({ type: 'lift', floor: floor.num, coreIdx, x: liftLeft, y: yTop, w: liftW, h: innerH });
    }

    drawElevatorShafts(ctx, minF, maxF, geo) {
      for (let c = 0; c < D.MAX_WIDTH_TIER; c++) {
        let highestLiftFloor = 0;
        for (let f = 1; f <= this.sim.state.maxBuiltFloor; f++) {
          const fl = this.sim.getFloor(f);
          if (fl?.wings[c] && fl?.cores[c]?.lift) highestLiftFloor = f;
        }
        if (highestLiftFloor === 0) continue;

        const el = this.sim.elevators[c];
        if (el.yFloor < minF - 1 || el.yFloor > maxF + 1) continue;

        const cabW = 36;
        const cabH = 62;
        const cx = geo.liftXs[c];
        const cy = -(el.yFloor - 1) * L.FLOOR_H - L.SLAB_H - cabH;

        ctx.strokeStyle = '#475569'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, -highestLiftFloor * L.FLOOR_H); ctx.lineTo(cx, cy); ctx.stroke();

        ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.roundRect(cx - cabW * 0.5, cy, cabW, cabH, 4); ctx.fill(); ctx.stroke();

        if (el.passengers.length > 0) {
          ctx.fillStyle = '#0f172a'; ctx.font = '700 9px system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(`👤${el.passengers.length}`, cx, cy + 16);
        }

        const slide = el.doorOpen * (cabW * 0.38);
        ctx.fillStyle = 'rgba(148,163,184,0.8)';
        ctx.fillRect(cx - cabW * 0.5 + 2, cy + 4, cabW * 0.45 - slide, cabH - 8);
        ctx.fillRect(cx + 2 + slide, cy + 4, cabW * 0.45 - slide, cabH - 8);
      }
    }

    drawVisitors(ctx, minF, maxF, geo) {
      const actMap = {
        eat: '🍜', sip: '☕', read: '📖', fashion: '🛍️', type: '💻',
        sparkle: '✨', workout: '💪', play: '🎮', watch: '🍿', relax: '💆', shop: '🛒', browse: '📝',
      };

      for (const v of this.sim.visitors) {
        if (v.state === 'ride_lift') continue;
        if (v.yFloor < minF - 1 || v.yFloor > maxF + 1) continue;

        const baseY = -(v.yFloor - 1) * L.FLOOR_H - L.SLAB_H;
        const bob = v.state === 'activity' ? Math.sin(v.walkPhase * 0.6) * 1.4 : (v.state === 'ride_escalator' ? 0 : Math.abs(Math.sin(v.walkPhase)) * 2.8);
        let x = v.x;
        const frac = v.yFloor - Math.floor(v.yFloor);
        if (v.state === 'ride_escalator') {
          x = (geo.escalatorXs[v.transitCore] ?? geo.escalatorXs[0]) - 13 + frac * 26;
        } else if (v.state === 'climb_stairs') {
          x = (geo.stairsXs[v.transitCore] ?? geo.stairsXs[0]) - 12 + frac * 24;
        }
        const y = baseY - bob;

        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(15,23,42,0.22)'; ctx.beginPath(); ctx.ellipse(0, bob - 1, 5.5, 2, 0, 0, Math.PI * 2); ctx.fill();
        const swing = v.state === 'activity' || v.state === 'wait_lift' ? 0 : Math.sin(v.walkPhase) * 3.5;
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-2, -9); ctx.lineTo(-2 + swing, 0); ctx.moveTo(2, -9); ctx.lineTo(2 - swing, 0); ctx.stroke();
        ctx.fillStyle = v.shirt; ctx.beginPath(); ctx.roundRect(-5, -21, 10, 13, 3); ctx.fill();
        ctx.fillStyle = v.skin; ctx.beginPath(); ctx.arc(0, -26, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = v.hair; ctx.beginPath(); ctx.arc(0, -27.5, 5, Math.PI, 0); ctx.fill();

        if (v.state === 'activity') {
          const prop = actMap[D.STAND_MAP[v.standId]?.activity];
          if (prop) {
            ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(prop, 9, -18 + Math.sin(this.time * 4 + v.id) * 2);
          }
        }
        if (v.moodFlash > 0 || v.state === 'wait_lift') {
          ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(v.mood >= 72 ? '😊' : v.mood >= 48 ? '😐' : '😟', 0, -35);
        }
        ctx.restore();
      }
    }

    drawRoofAndCrane(ctx, geo) {
      const topFloorNum = this.sim.state.maxBuiltFloor;
      const topFloor = this.sim.getFloor(topFloorNum);
      const roofY = -topFloorNum * L.FLOOR_H;

      // Center roof banner on top floor's actual unlocked wings!
      let minLX = geo.rightX;
      let maxRX = geo.rightX;
      if (topFloor) {
        for (let w = 0; w < D.MAX_WIDTH_TIER; w++) {
          if (topFloor.wings[w]) {
            minLX = Math.min(minLX, geo.wingLefts[w]);
            maxRX = Math.max(maxRX, geo.wingRights[w]);
          }
        }
      }
      if (maxRX <= minLX) { minLX = geo.wingLefts[0]; maxRX = geo.wingRights[0]; }
      const centerTower = (minLX + maxRX) * 0.5;

      if (topFloorNum < D.MAX_FLOORS) {
        const cx = minLX + 120;
        ctx.fillStyle = '#eab308'; ctx.fillRect(cx - 5, roofY - 108, 10, 96);
        ctx.strokeStyle = '#713f12'; ctx.lineWidth = 1.5;
        for (let cy = roofY - 16; cy > roofY - 104; cy -= 14) {
          ctx.beginPath(); ctx.moveTo(cx - 5, cy); ctx.lineTo(cx + 5, cy - 12); ctx.stroke();
        }
        ctx.fillStyle = '#facc15'; ctx.fillRect(cx - 48, roofY - 108, 178, 8);
        ctx.fillStyle = '#475569'; ctx.fillRect(cx - 52, roofY - 110, 18, 14);
        const sway = Math.sin(this.time * 1.4) * 9;
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx + 110, roofY - 100); ctx.lineTo(cx + 110 + sway, roofY - 56); ctx.stroke();
        ctx.fillStyle = '#f97316'; ctx.fillRect(cx + 104 + sway, roofY - 58, 12, 10);

        const nextFloor = topFloorNum + 1;
        const cost = D.getFloorUnlockCost(nextFloor);
        const avail = this.sim.getAvailableWingsForFloor(nextFloor);
        const canAfford = this.sim.state.cash >= cost;
        const hovered = this.hoverTarget?.type === 'unlockFloor';
        const bw = 266; const bh = 44;
        const bx = Math.max(cx + 130, centerTower - bw * 0.5);
        const by = roofY - 78;

        ctx.save();
        ctx.fillStyle = canAfford ? (hovered ? '#f59e0b' : '#10b981') : '#334155';
        ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 12); ctx.fill();
        ctx.strokeStyle = canAfford ? '#fef08a' : '#64748b'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`＋ Buka Lantai ${nextFloor} (4 Ruko)${avail.length > 1 ? ' · Pilih Blok!' : ''}`, bx + bw * 0.5, by + 18);
        ctx.font = '600 10.5px system-ui, sans-serif';
        ctx.fillStyle = canAfford ? '#fef9c3' : '#cbd5e1';
        ctx.fillText(`Biaya: ${D.formatMoney(cost)}`, bx + bw * 0.5, by + 35);
        ctx.restore();

        this.hitBoxes.push({ type: 'unlockFloor', x: bx, y: by, w: bw, h: bh });
      } else {
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.moveTo(centerTower - 46, roofY - 12); ctx.lineTo(centerTower, roofY - 134); ctx.lineTo(centerTower + 46, roofY - 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.font = '800 16px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('👑 PUNCAK BOS MENARA 150!', centerTower, roofY - 146);
      }
    }

    drawBonusCoins(ctx) {
      for (const c of this.sim.bonusCoins) {
        const cy = c.y + Math.sin(c.bob) * 6;
        const glow = ctx.createRadialGradient(c.x, cy, 3, c.x, cy, 24);
        glow.addColorStop(0, 'rgba(250,204,21,0.7)'); glow.addColorStop(1, 'rgba(250,204,21,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(c.x, cy, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(c.x, cy, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#78350f'; ctx.font = '900 12px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('Rp', c.x, cy + 4);
        this.hitBoxes.push({ type: 'bonusCoin', id: c.id, x: c.x - 18, y: cy - 18, w: 36, h: 36 });
      }
    }

    drawParticles(ctx) {
      for (const p of this.sim.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    drawFloatingTexts(ctx) {
      ctx.textAlign = 'center';
      for (const ft of this.sim.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, Math.max(0, ft.life / ft.maxLife) * 1.4);
        ctx.font = `800 ${Math.round(12 * ft.scale)}px system-ui, sans-serif`;
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }
  }

  global.TowerRenderer = TowerRenderer;
})(window);
