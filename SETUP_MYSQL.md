# Panduan Setup MySQL & Login Google — Bos Menara

Game ini bisa dimainkan **langsung secara lokal** (buka `index.html`), atau **online dengan Login Google, Nama Menara, UID unik, Cloud Save MySQL, dan Fitur Add Friend** menggunakan server Node.js + Express bawaan di folder `server/`.

---

## 1. Siapkan Database MySQL
Pastikan MySQL sudah aktif (misalnya lewat **XAMPP**, **Laragon**, **MySQL Installer**, atau **Docker**).

Impor file skema [database/schema.sql](database/schema.sql):
- **Via phpMyAdmin:** Buka phpMyAdmin → Tab **Import** → pilih `database/schema.sql` → klik **Go / Kirim**.
- **Via terminal CLI:**
  ```bash
  mysql -u root -p < database/schema.sql
  ```

Skema ini akan membuat database `bos_menara` lengkap dengan tabel:
- `users` (akun Google, `uid` unik `BM-XXXXXX`, `tower_name`)
- `player_saves` (ringkasan progres + `state_json` lengkap)
- `friendships` (relasi teman via UID)
- `tower_leaderboard` (view peringkat global)

---

## 2. Siapkan Google OAuth 2.0 Client ID (Gratis)
1. Buka **Google Cloud Console** → buat project baru.
2. Masuk ke **APIs & Services → OAuth consent screen** → pilih **External**, isi nama aplikasi `Bos Menara` & email kamu.
3. Masuk ke **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
4. Pilih tipe **Web application**.
5. Di bagian **Authorized JavaScript origins**, tambahkan:
   - `http://localhost:3000`
   - (nanti tambahkan juga domain hosting kamu, misal `https://bosmenara.domainmu.com`)
6. Salin **Client ID** (`xxxxx.apps.googleusercontent.com`).

---

## 3. Konfigurasi `.env` & Jalankan Server
1. Salin `.env.example` menjadi `.env`:
   ```bash
   copy .env.example .env
   ```
2. Edit `.env`, isi koneksi MySQL (`DB_HOST`, `DB_USER`, `DB_PASSWORD`), `JWT_SECRET`, dan `GOOGLE_CLIENT_ID`.
3. Install dependency & jalankan server:
   ```bash
   npm install
   npm start
   ```
4. Buka browser di **`http://localhost:3000`**.

---

## 4. Alur Pemain
1. Klik tombol **Masuk / Profil** di kanan atas → klik **Login dengan Google**.
2. Saat **pertama kali masuk**, muncul modal wajib mengisi **Nama Menara**.
3. Pemain langsung menerima **UID Unik** (contoh: `BM-8F4K2A`) yang bisa disalin & dibagikan.
4. Teman cukup membuka panel **Teman → Tambah UID**, lalu bisa langsung **Melihat Progres Menara** temannya (lantai tertinggi, lebar ruko 4/8/12, parkir lebar & tingkat, kepuasan, kekayaan, dan isi lantai!).
