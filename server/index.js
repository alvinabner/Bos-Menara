/* ==========================================================================
   BOS MENARA — Backend API Server (Express + MySQL + Google Sign-In)
   ========================================================================== */

require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'dev_insecure_change_me_in_env';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const googleClient = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null;

const app = express();
app.use(express.json({ limit: '2mb' }));

// Koneksi pool MySQL
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'bos_menara',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
});

// Generator UID ramah pemain: BM-8F4K2A (hindari karakter mirip 0/O/1/I)
const UID_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
function randomUidCode() {
  let out = 'BM-';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    out += UID_CHARS[bytes[i] % UID_CHARS.length];
  }
  return out;
}

async function generateUniqueUid(conn) {
  for (let attempt = 0; attempt < 15; attempt++) {
    const uid = randomUidCode();
    const [rows] = await conn.query('SELECT id FROM users WHERE uid = ? LIMIT 1', [uid]);
    if (rows.length === 0) return uid;
  }
  return 'BM-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

function signSession(user) {
  return jwt.sign({ userId: user.id, uid: user.uid }, JWT_SECRET, { expiresIn: '30d' });
}

function requireAuth(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Harap login terlebih dahulu.' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    req.userUid = decoded.uid;
    return next();
  } catch (e) {
    return res.status(401).json({ error: 'Sesi login tidak valid atau kedaluwarsa.' });
  }
}

function sanitizeTowerName(raw) {
  const name = String(raw || '').trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 32) {
    return { ok: false, error: 'Nama menara harus 3–32 karakter.' };
  }
  return { ok: true, name };
}

function normalizeUid(raw) {
  return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

async function checkDb() {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (e) {
    return false;
  }
}

// ---- API Routes ----

app.get('/api/health', async (_req, res) => {
  const dbOk = await checkDb();
  res.status(dbOk ? 200 : 503).json({
    ok: dbOk,
    dbConnected: dbOk,
    googleAuthEnabled: Boolean(GOOGLE_CLIENT_ID),
  });
});

app.get('/api/config', async (_req, res) => {
  const dbConnected = await checkDb();
  res.json({
    googleClientId: GOOGLE_CLIENT_ID || null,
    dbConnected,
    mode: dbConnected ? 'mysql' : 'offline',
  });
});

// Verifikasi login Google & buat/ambil akun MySQL + UID
app.post('/api/auth/google', async (req, res) => {
  if (!googleClient) {
    return res.status(503).json({ error: 'GOOGLE_CLIENT_ID belum diatur di file .env server.' });
  }
  const idToken = req.body?.idToken;
  if (!idToken) return res.status(400).json({ error: 'Token Google tidak ditemukan.' });

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch (err) {
    return res.status(401).json({ error: 'Verifikasi akun Google gagal.' });
  }

  const googleSub = payload.sub;
  const email = payload.email || '';
  const displayName = payload.name || email.split('@')[0] || 'Bos';
  const avatarUrl = payload.picture || null;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query('SELECT * FROM users WHERE google_sub = ? LIMIT 1', [googleSub]);
    let user;
    if (existing.length > 0) {
      user = existing[0];
      await conn.query(
        'UPDATE users SET email = ?, display_name = ?, avatar_url = ?, last_login_at = NOW() WHERE id = ?',
        [email, displayName, avatarUrl, user.id]
      );
      user.email = email;
      user.display_name = displayName;
      user.avatar_url = avatarUrl;
    } else {
      const uid = await generateUniqueUid(conn);
      const [insertRes] = await conn.query(
        'INSERT INTO users (uid, google_sub, email, display_name, avatar_url, tower_name) VALUES (?, ?, ?, ?, ?, NULL)',
        [uid, googleSub, email, displayName, avatarUrl]
      );
      user = {
        id: insertRes.insertId,
        uid,
        email,
        display_name: displayName,
        avatar_url: avatarUrl,
        tower_name: null,
      };
    }

    const [saveRows] = await conn.query('SELECT state_json, updated_at FROM player_saves WHERE user_id = ? LIMIT 1', [user.id]);
    await conn.commit();

    const token = signSession(user);
    return res.json({
      token,
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.display_name,
        avatarUrl: user.avatar_url,
        towerName: user.tower_name,
      },
      needsTowerName: !user.tower_name,
      save: saveRows.length > 0 ? JSON.parse(saveRows[0].state_json) : null,
      saveUpdatedAt: saveRows.length > 0 ? saveRows[0].updated_at : null,
    });
  } catch (err) {
    await conn.rollback();
    console.error('[auth/google]', err);
    return res.status(500).json({ error: 'Gagal mengakses database MySQL.' });
  } finally {
    conn.release();
  }
});

// Ambil profil & save sendiri
app.get('/api/me', requireAuth, async (req, res) => {
  try {
    const [users] = await pool.query(
      'SELECT uid, email, display_name, avatar_url, tower_name, created_at FROM users WHERE id = ? LIMIT 1',
      [req.userId]
    );
    if (users.length === 0) return res.status(404).json({ error: 'Akun tidak ditemukan.' });
    const u = users[0];
    const [saves] = await pool.query('SELECT state_json, updated_at FROM player_saves WHERE user_id = ? LIMIT 1', [req.userId]);
    res.json({
      user: {
        uid: u.uid,
        email: u.email,
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        towerName: u.tower_name,
        createdAt: u.created_at,
      },
      needsTowerName: !u.tower_name,
      save: saves.length > 0 ? JSON.parse(saves[0].state_json) : null,
      saveUpdatedAt: saves.length > 0 ? saves[0].updated_at : null,
    });
  } catch (err) {
    console.error('[GET /api/me]', err);
    res.status(500).json({ error: 'Kesalahan server.' });
  }
});

// Set / ubah Nama Menara (onboarding pertama kali masuk!)
app.post('/api/me/tower-name', requireAuth, async (req, res) => {
  const check = sanitizeTowerName(req.body?.towerName);
  if (!check.ok) return res.status(400).json({ error: check.error });

  try {
    await pool.query('UPDATE users SET tower_name = ? WHERE id = ?', [check.name, req.userId]);
    res.json({ ok: true, towerName: check.name });
  } catch (err) {
    console.error('[POST /api/me/tower-name]', err);
    res.status(500).json({ error: 'Gagal menyimpan nama menara.' });
  }
});

// Simpan progres menara ke MySQL
app.put('/api/me/save', requireAuth, async (req, res) => {
  const state = req.body?.state;
  const summary = req.body?.summary || {};
  if (!state || typeof state !== 'object') {
    return res.status(400).json({ error: 'Data save tidak valid.' });
  }

  const cash = Number(state.cash) || 0;
  const totalEarned = Number(state.totalEarned) || 0;
  const maxBuiltFloor = Math.max(1, Math.min(150, Number(state.maxBuiltFloor) || 1));
  const widthTier = Math.max(1, Math.min(3, Number(state.widthTier) || 1));
  const rukoPerFloor = widthTier * 4;
  const parkW = Math.max(1, Math.min(4, Number(state.parkingWidthLevel) || 1));
  const parkH = Math.max(1, Math.min(6, Number(state.parkingHeightLevel) || 1));
  const happiness = Math.max(0, Math.min(100, Number(state.happiness) || 0));
  const visitorsServed = Math.max(0, Math.floor(Number(state.totalVisitorsServed) || 0));
  const carsServed = Math.max(0, Math.floor(Number(state.totalCarsServed) || 0));
  const incomePerSec = Math.max(0, Number(summary.incomePerSec) || 0);
  const occupiedSlots = Math.max(0, Math.floor(Number(summary.occupiedSlots) || 0));
  const jsonStr = JSON.stringify(state);

  try {
    await pool.query(
      `INSERT INTO player_saves (
        user_id, cash, total_earned, max_built_floor, width_tier, ruko_per_floor,
        parking_width_level, parking_height_level, happiness,
        total_visitors_served, total_cars_served, income_per_sec, occupied_slots, state_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        cash = VALUES(cash),
        total_earned = VALUES(total_earned),
        max_built_floor = VALUES(max_built_floor),
        width_tier = VALUES(width_tier),
        ruko_per_floor = VALUES(ruko_per_floor),
        parking_width_level = VALUES(parking_width_level),
        parking_height_level = VALUES(parking_height_level),
        happiness = VALUES(happiness),
        total_visitors_served = VALUES(total_visitors_served),
        total_cars_served = VALUES(total_cars_served),
        income_per_sec = VALUES(income_per_sec),
        occupied_slots = VALUES(occupied_slots),
        state_json = VALUES(state_json)`,
      [
        req.userId, cash, totalEarned, maxBuiltFloor, widthTier, rukoPerFloor,
        parkW, parkH, happiness, visitorsServed, carsServed, incomePerSec, occupiedSlots, jsonStr,
      ]
    );
    res.json({ ok: true, savedAt: new Date().toISOString() });
  } catch (err) {
    console.error('[PUT /api/me/save]', err);
    res.status(500).json({ error: 'Gagal menyimpan progres ke MySQL.' });
  }
});

// Daftar teman + progres ringkas
app.get('/api/friends', requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
        u.uid, u.display_name AS displayName, u.avatar_url AS avatarUrl, u.tower_name AS towerName,
        COALESCE(s.max_built_floor, 1) AS maxBuiltFloor,
        COALESCE(s.width_tier, 1) AS widthTier,
        COALESCE(s.ruko_per_floor, 4) AS rukoPerFloor,
        COALESCE(s.parking_width_level, 1) AS parkingWidthLevel,
        COALESCE(s.parking_height_level, 1) AS parkingHeightLevel,
        COALESCE(s.happiness, 78) AS happiness,
        COALESCE(s.total_earned, 0) AS totalEarned,
        COALESCE(s.income_per_sec, 0) AS incomePerSec,
        COALESCE(s.occupied_slots, 0) AS occupiedSlots,
        COALESCE(s.total_visitors_served, 0) AS totalVisitorsServed,
        s.updated_at AS updatedAt
      FROM friendships f
      INNER JOIN users u ON u.id = f.friend_user_id
      LEFT JOIN player_saves s ON s.user_id = u.id
      WHERE f.user_id = ?
      ORDER BY s.max_built_floor DESC, s.total_earned DESC`,
      [req.userId]
    );
    res.json({ friends: rows });
  } catch (err) {
    console.error('[GET /api/friends]', err);
    res.status(500).json({ error: 'Gagal mengambil daftar teman.' });
  }
});

// Tambah teman berdasarkan UID (otomatis terhubung dua arah!)
app.post('/api/friends/add', requireAuth, async (req, res) => {
  const uid = normalizeUid(req.body?.uid);
  if (!uid) return res.status(400).json({ error: 'Masukkan UID teman yang valid.' });
  if (uid === req.userUid) return res.status(400).json({ error: 'Tidak bisa menambahkan UID kamu sendiri.' });

  const conn = await pool.getConnection();
  try {
    const [targets] = await conn.query('SELECT id, uid, tower_name, display_name FROM users WHERE uid = ? LIMIT 1', [uid]);
    if (targets.length === 0) {
      return res.status(404).json({ error: `Pemain dengan UID "${uid}" tidak ditemukan.` });
    }
    const target = targets[0];
    await conn.beginTransaction();
    await conn.query('INSERT IGNORE INTO friendships (user_id, friend_user_id) VALUES (?, ?)', [req.userId, target.id]);
    await conn.query('INSERT IGNORE INTO friendships (user_id, friend_user_id) VALUES (?, ?)', [target.id, req.userId]);
    await conn.commit();
    res.json({
      ok: true,
      friend: {
        uid: target.uid,
        towerName: target.tower_name || target.display_name,
        displayName: target.display_name,
      },
    });
  } catch (err) {
    await conn.rollback();
    console.error('[POST /api/friends/add]', err);
    res.status(500).json({ error: 'Gagal menambahkan teman.' });
  } finally {
    conn.release();
  }
});

// Hapus teman
app.delete('/api/friends/:uid', requireAuth, async (req, res) => {
  const uid = normalizeUid(req.params.uid);
  try {
    const [targets] = await pool.query('SELECT id FROM users WHERE uid = ? LIMIT 1', [uid]);
    if (targets.length > 0) {
      await pool.query(
        'DELETE FROM friendships WHERE (user_id = ? AND friend_user_id = ?) OR (user_id = ? AND friend_user_id = ?)',
        [req.userId, targets[0].id, targets[0].id, req.userId]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/friends/:uid]', err);
    res.status(500).json({ error: 'Gagal menghapus teman.' });
  }
});

// Lihat detail progres menara teman via UID (snapshot lantai & stand)
app.get('/api/players/:uid', requireAuth, async (req, res) => {
  const uid = normalizeUid(req.params.uid);
  try {
    const [rows] = await pool.query(
      `SELECT u.uid, u.display_name, u.avatar_url, u.tower_name, s.*
       FROM users u
       LEFT JOIN player_saves s ON s.user_id = u.id
       WHERE u.uid = ? LIMIT 1`,
      [uid]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Pemain tidak ditemukan.' });
    const r = rows[0];
    let floorPreview = [];
    if (r.state_json) {
      try {
        const parsed = JSON.parse(r.state_json);
        floorPreview = (parsed.floors || [])
          .filter((fl) => fl && fl.unlocked)
          .slice(0, 12)
          .map((fl) => ({
            num: fl.num,
            wings: Array.isArray(fl.wings) ? fl.wings : [true, false, false],
            slots: (fl.slots || []).map((sl) => (sl ? { standId: sl.standId, level: sl.level } : null)),
            cores: fl.cores || [{ escalator: Boolean(fl.escalator), lift: Boolean(fl.lift) }],
          }));
      } catch (e) {
        floorPreview = [];
      }
    }

    res.json({
      uid: r.uid,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      towerName: r.tower_name || 'Menara Tanpa Nama',
      maxBuiltFloor: r.max_built_floor || 1,
      widthTier: r.width_tier || 1,
      rukoPerFloor: r.ruko_per_floor || 4,
      parkingWidthLevel: r.parking_width_level || 1,
      parkingHeightLevel: r.parking_height_level || 1,
      happiness: Number(r.happiness || 78),
      totalEarned: Number(r.total_earned || 0),
      incomePerSec: Number(r.income_per_sec || 0),
      occupiedSlots: Number(r.occupied_slots || 0),
      totalVisitorsServed: Number(r.total_visitors_served || 0),
      totalCarsServed: Number(r.total_cars_served || 0),
      updatedAt: r.updated_at || null,
      floorPreview,
    });
  } catch (err) {
    console.error('[GET /api/players/:uid]', err);
    res.status(500).json({ error: 'Gagal memuat progres teman.' });
  }
});

// Peringkat Global (Top 20 Menara)
app.get('/api/leaderboard', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM tower_leaderboard LIMIT 20');
    res.json({ leaderboard: rows });
  } catch (err) {
    console.error('[GET /api/leaderboard]', err);
    res.status(500).json({ error: 'Gagal memuat peringkat.' });
  }
});

// Serve static frontend files from project root
app.use(express.static(path.join(__dirname, '..')));

app.listen(PORT, async () => {
  const dbOk = await checkDb();
  console.log(`\n🏢 Bos Menara server berjalan di http://localhost:${PORT}`);
  console.log(`   MySQL   : ${dbOk ? 'TERHUBUNG ✅' : 'BELUM TERHUBUNG ⚠️ (cek .env & impor database/schema.sql)'}`);
  console.log(`   Google  : ${GOOGLE_CLIENT_ID ? 'AKTIF ✅' : 'BELUM DIATUR ⚠️ (isi GOOGLE_CLIENT_ID di .env)'}\n`);
});
