# MY POS Tauri (Offline-First Desktop & Android)

Aplikasi POS 1:1 dari `my-pos` yang dimigrasi ke **Vite + React + Tauri v2** agar berjalan **100% lokal tanpa internet & tanpa SSL** bersama backend Go (`my-pos-backend`).

## Menjalankan Mode Dev (Browser / LAN)
```bash
npm install --legacy-peer-deps
npm run dev
```
Buka `http://<ip-homelab>:5174`, masukkan alamat server backend Go (`http://<ip-homelab>:8080`), lalu login.

## Build Installer Desktop & Android
- **Via GitHub Actions (Disarankan)**: Push repo ini ke GitHub → buka tab **Actions** → jalankan workflow **`Build MY POS (Desktop & Android)`** → unduh file `.exe`, `.AppImage`, `.deb`, dan `.apk` (sudah otomatis mengaktifkan `usesCleartextTraffic="true"` untuk HTTP LAN dan izin `CAMERA` untuk barcode scanner).
- **Lokal**:
  - Desktop: `npm run tauri -- build`
  - Android: `npm run tauri -- android init && npm run tauri -- android build --apk true`
