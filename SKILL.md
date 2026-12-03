---
name: cartown-autofarm
description: Run and debug the Car Town auto-farm loop via CDP.
version: 0.1.0
author: the owner Varian (TevepeeS), Ridha — Hermes Agent
license: MIT
platforms: [macos]
metadata:
  hermes:
    tags: [automation, cdp, game, flash, ruffle]
    related_skills: []
---

# Car Town Auto-Farm Skill

Otomasi farming job di Car Town (https://cartown.fbgamesweb.com/, revival fan-made, SWF via Ruffle di canvas) di Mac homelab, via CDP + scene graph Flash — BUKAN pixel clicking, BUKAN vision.

## When to Use
- Mulai/stop/hitung hasil farming loop Car Town di homelab.
- Debug klik/popup Car Town yang gagal.
- Menganalisa job mana yang worth it (coin/XP per jam).
- Don't use for: game Flash lain (klas beda), main di laptop the owner M1 (ini homelab-only).

## Prerequisites
- Instance Chrome bot terpisah: `~/.hermes/chrome-cartown` (Chrome 158 BLOKIR remote debugging di profil default — wajib `--user-data-dir` terpisah).
- Chrome bot jalan dengan `--remote-debugging-port=9222 --no-first-run --no-default-browser-check`.
- CDP hidup: check `terminal(command="curl -s http://127.0.0.1:9222/json/list")` → tab dengan url `cartown.fbgamesweb.com`, type `page`.
- Login sesi TIDAK pernah dikirim via chat. Login dilakukan the owner via screen share ke instance bot. Satu akun = satu sesi aktif = satu tab.
- Skrip di `~/.hermes/scripts/`: `cdp_eval.js` (Runtime.evaluate), `cdp_shot.js` (screenshot), `ct_multi.js` (loop utama multi-bay).
- Node 22+ (built-in WebSocket untuk CDP client).

## Arsitektur Inti (WAJIB dipahami sebelum debug)
1. **Scene graph Flash, bukan pixel.** Runtime global: `window.flashPlayer`. Root: `flashPlayer.stage.root`. CSS→stage koordinat: `stage = (css - offsetX) / scaleX` (dari `flashPlayer.layout`).
2. **Klik = dispatch AS3 MouseEvent langsung ke node**, bukan `Input.dispatchMouseEvent` DOM:
   ```js
   const ME = getDefinitionByName('flash.events.MouseEvent');
   node.dispatchEvent(new ME(ME.MOUSE_DOWN, true, false, cen.x, cen.y));
   // lalu MOUSE_UP, CLICK — tiga event, koordinat pakai node._centroid
   ```
   DOM synthetic event TIDAK membuka popup. CDP Input dispatch bekerja TAPI butuh `clickCount:1` + jeda 200ms press→release — pakai hanya untuk elemen HTML (bukan canvas game).
3. **Kelas penting:** `WorkBayFloorObj` (`_carSprite===null`=kosong, `_centroid`, `_stateType`), `PopupContainer`, `WorkBayTaskSprite` (popup job; punya TextField teks job + `TextButton` 'Start'), `PopupCloseButtonDecorator` (tombol X popup), `TextButton`, `CarRestorationBuildConstructionPopup`.
4. **State bay:** 0=idle siap start job, 1=job berjalan, 2=restorasi berjalan, 3/4=selesai siap collect. **Klik bay state 3/4 = auto-collect TANPA popup** (bukti: coins naik +50 walau handler collect tidak menemukan tombol).

## Procedure — Menjalankan Farm
1. Pastikan tab game CDP hidup (Prerequisites). Kalau mati, minta the owner buka Chrome bot via screen share + login — JANGAN minta password.
2. Scan bay: walk root cari `WorkBayFloorObj`, output `{cssX, st, car}` per bay (lihat `JS_SCAN` di `ct_multi.js`).
3. Jalankan loop: `terminal(command="node ~/.hermes/scripts/ct_multi.js 0", background=true, notify=true)`. Per cycle: bay st3/4 → klik (auto-collect); bay st0 → klik → popup job → cari `WorkBayTaskSprite` berisi teks 'FUZZY DICE' → klik `TextButton` 'Start' di dalamnya; popup lain → tutup via `PopupCloseButtonDecorator`; st1/2 → SKIP (restorasi, jangan sentuh).
4. Verifikasi tiap cycle: log `coins=NN,NNN` naik +50 per job selesai. Completion criterion: setidaknya 1 `STARTED` + coins naik dalam 2 cycle pertama.
5. Kontrol: "Ridha stop" = kill background process. "Ridha mulai" = jalankan lagi. Screenshot untuk the owner: `cdp_shot.js /tmp/ct_x.png` + `vision_analyze`.

## Katalog Job (ter-extract dari scene graph, 2026-12-03)
| Job | Durasi | Coin | XP | Coin/h | XP/h |
|---|---|---|---|---|---|
| Fuzzy Dice | 2min | 50 | 5 | 1500 | 150 |
| Car Wash | 5min | 90 | 10 | 1080 | 120 |
| Wiper Fluid | 5min | 25 | 10 | 300 | 120 (lvl33) |
| Oil Change | 30min | 250 | 20 | 500 | 40 |
| New Tires | 2h | 335 | 38 | 167 | 19 |
| New Wheels | 4h | 500 | 63 | 125 | 16 |
| Paint Job | 12h | 1175 | 120 | 98 | 10 |
| Window Tint | 24h | 2000 | 160 | 83 | 7 |
| Engine Tune | 48h | 2675 | 250 | 56 | 5 |
**Fuzzy Dice menang semua metrik.** Transmission Flush (3.075 coin/30min = 6.150 coin/h) terkunci sampai level 66 — ganti otomatis saat level cukup.

## Pitfalls
- **XP counter bukan TextField** biasa — tidak terbaca regex; baca via screenshot+vision (angka di bawah tulisan Level).
- **Filter bay cssX>700 sensitif pan kamera**: loop lama pakai bay paling kanan. `ct_multi.js` sudah scan SEMUA bay jadi lebih tahan geser view — tapi bay target tetap harus terlihat di viewport.
- **Bay restorasi (st2) JANGAN diklik tanpa izin**: membuka `CarRestorationBuildConstructionPopup`. Quit Challenge = irreversible (progress 32% + parts hilang). Tanya the owner dulu.
- **Satu akun satu sesi**: kalau the owner buka tab game di profil utama, sesi bot bisa bentrok/ter-logout. Minta the owner tutup tab profil utama.
- **Baca angka coin/XP dari game live**, bukan dari asumsi: walk TextField regex `/^\d[\d,]{4,}$/`.
- **Popup job = konten mengikuti klik target**: klik mobil ≠ klik bay. Pastikan node yang diklik `WorkBayFloorObj` (bukan sprite mobil).
- **Analisa popup jangan pakai vision dulu** — dump TextField via scene graph lebih akurat dan murah (contoh: restorasi terbaca lengkap: mobil, progress %, daftar parts x/y, tombol aksi). Vision hanya untuk gambar/ikon/angka yang bukan TextField (XP counter).
- **Stuck di Bay state aneh**: click bay, sleep 1500ms, dump semua TextField+class PopupContainer sebelum nebak — jangan vision dulu, scene graph dulu.
- Setelah restart Chrome atau game reload, koordinat bay (cssX) bisa berubah — scan ulang, jangan anggap mapping bay lama masih valid.
- **Gateway Discord thread**: kontrol perintah stop/mulai datang dari the owner di chat; loop berjalan `background=true` — poll via `process_manage`.

## Verification
- Coins live naik +50 per Fuzzy Dice selesai (regex TextField). XP +5 (baca via vision).
- Rate terverifikasi: ~26-27 job/jam/bay; multi-bay = jumlah bay × rate. 3 bay ≈ 3.900 coin/h.
- Log loop tiap cycle: `coins=`, `bays=744:C0,598:C2,...` (cssX:car?state) — pakai ini sebagai status snapshot.
- Setelah patch skill atau ubah script, jangan klaim selesai tanpa jalankan sekali (minimal 1 cycle sukses: STARTED + coins naik).

## Sinkronisasi ke Repo GitHub
- Sumber kebenaran skill ini: `~/.hermes/skills/devops/cartown-autofarm/`. Mirror publik: `~/Projects/second-brain-2/skills-bundle/cartown-autofarm/` → push ke `github.com/tevepees/second-brain` (main).
- Detail perintah sync: lihat `references/github-sync.md`. Intinya: `git pull --rebase` WAJIB sebelum push — remote sering maju dari lokal (auto-sync + commit lain), push tanpa rebase gagal fast-forward.
- Snapshot status jalan (baseline coins/XP, bay aktif) cepat basi — update sesekali, bukan tiap cycle. Procedure & pitfalls = isi jangka panjang, itu yang dijaga mutlak akurat.

## Snapshot Status
- Roadtrip & bay biofuel belum di-inspect (di luar view garage) — minta the owner geser kamera bila perlu dianalisa. Bay restorasi (Woody, opsi Buy All vs Quit) menunggu ACC the owner — quit = irreversible, jangan eksekusi sendiri.
