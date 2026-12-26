/* ==========================================================================
   BOS MENARA — Auth, UID, Nama Menara, Cloud Save MySQL & Friends Client
   Bekerja penuh saat server Node+MySQL aktif, dan tetap rapi di mode lokal!
   ========================================================================== */

(function (global) {
  'use strict';

  const TOKEN_KEY = 'bos_menara_jwt';
  const LOCAL_PROFILE_KEY = 'bos_menara_local_profile';
  const UID_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

  function generateLocalUid() {
    let out = 'BM-';
    for (let i = 0; i < 6; i++) {
      out += UID_CHARS[Math.floor(Math.random() * UID_CHARS.length)];
    }
    return out;
  }

  class AuthClient {
    constructor() {
      this.apiBase = window.location.protocol === 'file:' ? null : '';
      this.config = { googleClientId: null, dbConnected: false, mode: 'offline' };
      this.token = localStorage.getItem(TOKEN_KEY) || null;
      this.user = null; // { uid, displayName, email, avatarUrl, towerName }
      this.needsTowerName = false;
      this.saveTimer = null;
      this.gisLoaded = false;
      this.onChange = null;
    }

    isOnline() {
      return this.config.mode === 'mysql' && this.apiBase !== null;
    }

    isLoggedIn() {
      return Boolean(this.user && this.token && this.isOnline());
    }

    emit() {
      if (this.onChange) this.onChange(this.getStatus());
    }

    getStatus() {
      return {
        mode: this.config.mode,
        dbConnected: this.config.dbConnected,
        googleClientId: this.config.googleClientId,
        loggedIn: this.isLoggedIn(),
        user: this.user,
        needsTowerName: this.needsTowerName,
      };
    }

    loadLocalProfile() {
      try {
        const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
        if (raw) {
          this.user = JSON.parse(raw);
          this.needsTowerName = !this.user?.towerName;
        } else {
          this.user = {
            uid: generateLocalUid(),
            displayName: 'Bos Lokal',
            email: '',
            avatarUrl: null,
            towerName: null,
            isLocal: true,
          };
          this.needsTowerName = true;
          localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(this.user));
        }
      } catch (e) {
        this.user = { uid: generateLocalUid(), displayName: 'Bos Lokal', towerName: null, isLocal: true };
        this.needsTowerName = true;
      }
    }

    async init() {
      // Coba hubungi server API bila tidak dibuka lewat file://
      if (this.apiBase !== null) {
        try {
          const resp = await fetch(`${this.apiBase}/api/config`, { cache: 'no-store' });
          if (resp.ok) {
            this.config = await resp.json();
          }
        } catch (e) {
          this.config = { googleClientId: null, dbConnected: false, mode: 'offline' };
        }
      }

      if (this.isOnline() && this.token) {
        try {
          const me = await this.api('/api/me');
          this.user = me.user;
          this.needsTowerName = Boolean(me.needsTowerName);
          this.emit();
          return { restoredOnline: true, save: me.save };
        } catch (e) {
          // Token kedaluwarsa -> bersihkan
          this.token = null;
          localStorage.removeItem(TOKEN_KEY);
        }
      }

      // Bila offline atau belum login Google, muat profil lokal agar UID & Nama Menara tetap ada
      this.loadLocalProfile();
      this.emit();
      return { restoredOnline: false, save: null };
    }

    async api(endpoint, options = {}) {
      if (this.apiBase === null) {
        throw new Error('Server MySQL belum dijalankan (mode lokal).');
      }
      const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
      if (this.token) headers.Authorization = `Bearer ${this.token}`;
      const res = await fetch(`${this.apiBase}${endpoint}`, {
        ...options,
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Request gagal (${res.status})`);
      return data;
    }

    loadGoogleScript() {
      if (this.gisLoaded || document.getElementById('gis-script')) {
        return Promise.resolve(true);
      }
      return new Promise((resolve) => {
        const s = document.createElement('script');
        s.id = 'gis-script';
        s.src = 'https://accounts.google.com/gsi/client';
        s.async = true;
        s.defer = true;
        s.onload = () => {
          this.gisLoaded = true;
          resolve(true);
        };
        s.onerror = () => resolve(false);
        document.head.appendChild(s);
      });
    }

    async renderGoogleButton(containerEl, onSuccess, onError) {
      if (!this.config.googleClientId) {
        containerEl.innerHTML = `<div class="info-box" style="font-size:12px;color:#475569">
          <strong>Info:</strong> Untuk mengaktifkan tombol Login Google, isi <code>GOOGLE_CLIENT_ID</code> di file <code>.env</code> server lalu restart server. Lihat <b>SETUP_MYSQL.md</b>.
        </div>`;
        return;
      }
      const ok = await this.loadGoogleScript();
      if (!ok || !window.google?.accounts?.id) {
        containerEl.innerHTML = `<div class="info-box" style="font-size:12px;color:#dc2626">
          Gagal memuat SDK Google Sign-In. Periksa koneksi internetmu.
        </div>`;
        return;
      }

      window.google.accounts.id.initialize({
        client_id: this.config.googleClientId,
        callback: async (response) => {
          try {
            const data = await this.api('/api/auth/google', {
              method: 'POST',
              body: JSON.stringify({ idToken: response.credential }),
            });
            this.token = data.token;
            localStorage.setItem(TOKEN_KEY, this.token);
            this.user = data.user;
            this.needsTowerName = Boolean(data.needsTowerName);
            this.emit();
            if (onSuccess) onSuccess(data);
          } catch (err) {
            if (onError) onError(err.message);
          }
        },
      });
      containerEl.innerHTML = '';
      window.google.accounts.id.renderButton(containerEl, {
        theme: 'outline',
        size: 'large',
        width: 280,
        text: 'signin_with',
        shape: 'pill',
      });
    }

    async setTowerName(towerName) {
      const cleaned = String(towerName || '').trim().replace(/\s+/g, ' ');
      if (cleaned.length < 3 || cleaned.length > 32) {
        throw new Error('Nama menara harus 3–32 karakter.');
      }

      if (this.isLoggedIn()) {
        const res = await this.api('/api/me/tower-name', {
          method: 'POST',
          body: JSON.stringify({ towerName: cleaned }),
        });
        this.user.towerName = res.towerName;
        this.needsTowerName = false;
        this.emit();
        return res.towerName;
      }

      // Mode lokal
      if (!this.user) this.loadLocalProfile();
      this.user.towerName = cleaned;
      this.needsTowerName = false;
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(this.user));
      this.emit();
      return cleaned;
    }

    scheduleCloudSave(state, summary) {
      if (!this.isLoggedIn()) return;
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => {
        this.pushCloudSave(state, summary).catch(() => {});
      }, 1500);
    }

    async pushCloudSave(state, summary) {
      if (!this.isLoggedIn()) return false;
      await this.api('/api/me/save', {
        method: 'PUT',
        body: JSON.stringify({ state, summary }),
      });
      return true;
    }

    logout() {
      this.token = null;
      localStorage.removeItem(TOKEN_KEY);
      this.loadLocalProfile();
      this.emit();
    }

    // Friends API (MySQL)
    async listFriends() {
      if (!this.isLoggedIn()) return [];
      const res = await this.api('/api/friends');
      return res.friends || [];
    }

    async addFriendByUid(uid) {
      if (!this.isLoggedIn()) throw new Error('Login Google + MySQL diperlukan untuk menambah teman.');
      return this.api('/api/friends/add', {
        method: 'POST',
        body: JSON.stringify({ uid }),
      });
    }

    async removeFriend(uid) {
      if (!this.isLoggedIn()) throw new Error('Harus login terlebih dahulu.');
      return this.api(`/api/friends/${encodeURIComponent(uid)}`, { method: 'DELETE' });
    }

    async getPlayerProgress(uid) {
      if (!this.isLoggedIn()) throw new Error('Login Google + MySQL diperlukan untuk melihat progres teman.');
      return this.api(`/api/players/${encodeURIComponent(uid)}`);
    }

    async getLeaderboard() {
      if (!this.isOnline()) return [];
      const res = await this.api('/api/leaderboard');
      return res.leaderboard || [];
    }
  }

  global.BM_AUTH = new AuthClient();
})(window);
