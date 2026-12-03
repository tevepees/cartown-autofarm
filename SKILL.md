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
3. **`NO_COLLECT_BTN` di log = bukan error.** Bay st3/4 tidak punya TextButton collect; reward AUTO-CREDIT begitu bay diklik (coins naik +50, bay kembali st0). Jangan buang waktu mencari tombol collect — verifikasi lewat delta coins saja.
4. **Kelas penting:** `WorkBayFloorObj` (`_carSprite===null`=kosong, `_centroid`, `_stateType`), `PopupContainer`, `WorkBayTaskSprite` (popup job; punya TextField teks job + `TextButton` 'Start'), `PopupCloseButtonDecorator` (tombol X popup), `TextButton`, `CarRestorationBuildConstructionPopup`.
4. **State bay:** 0=idle siap start job, 1=job berjalan, 2=restorasi berjalan, 3/4=selesai siap collect. **Klik bay state 3/4 = auto-collect TANPA popup** (bukti: coins naik +50 walau handler collect tidak menemukan tombol).

## Procedure — Reload Tab Tanpa Login Ulang (sesi masih valid)
- Sesi game TAHAN page reload: cukup tutup tab lama dan buka baru via CDP, tanpa login ulang. Urutan: `curl -s -X PUT "http://127.0.0.1:9222/json/close/<TAB_ID>"` lalu `curl -s -X PUT "http://127.0.0.1:9222/json/new?https://cartown.fbgamesweb.com/play"` (catatan: `/json/new` wajib PUT, GET ditolak Chrome modern). Verifikasi sesi valid: probe coins via TextField — kalau angka muncul (bukan halaman login), tidak perlu the owner.
- Setelah reload kamera/map RESET ke posisi lain — koordinat bay css berubah total. Scan ulang sebelum klik apa pun; loop live-scan sudah aman, tapi asumsi cssX manual basi.
- Popup reward (Mission Complete dsb) sering menyambut reload — tutup dulu sebelum start loop (lihat pitfall popup). Login ulang via screen share HANYA bila probe menunjukkan sesi mati.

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

## Distribusi & Instalasi (repo publik)
- README repo wajib punya bagian **Install as an agent skill** + penjelasan **agent mana yang didukung**. Tanpa itu repo terbaca sebagai kode lepas, bukan skill.
- Skill body = Markdown murni + script Node → agent-agnostic. Jalur install: Hermes `~/.hermes/skills/devops/<name>/`; Claude Code `~/.claude/skills/<name>/` (atau upload zip folder-root di Settings → Capabilities → Skills); Codex tidak punya skills dir → rujuk dari `AGENTS.md`; agen lain (Cursor, Gemini CLI, OpenCode) pakai layout `skills/<name>/SKILL.md` yang sama.
- Sebutkan eksplisit bahwa nama tool di SKILL.md (`terminal`, `skill_view`) khas Hermes dan harus diganti padanan agent pembaca.
- Working copy untuk push: `~/.hermes/cache/scratch/cartown-autofarm`. Commit pakai `-c user.name='the owner Varian' -c user.email='tevepees@users.noreply.github.com'`.
- Homelab **tidak punya `gh` CLI / GitHub token** → create repo, topics, description manual di UI; git push SSH tetap jalan.
- Screenshot demo sebelum masuk repo WAJIB dicek vision dulu: pastikan tidak ada username/email/akun kelihatan.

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
- **View bot STALE setelah the owner main di sesi lain (WAJIB reload sebelum resume):** dunia game di tab bot tidak sinkron dengan hasil perubahan the owner (collect manual, geser bay, beli bay) — klik collect STARTED menggantung tanpa efek, coins flat, bay nanggung st4. Prosedur standar resume setelah the owner main manual: reload tab via CDP DULU (cek sesi hidup + coins), baru start loop. Ini bukan stall sesi mati — reload saja cukup.
- **Gateway Discord thread**: kontrol perintah stop/mulai datang dari the owner di chat; loop berjalan `background=true` — poll via `process_manage`.

- **Menutup popup: AS3 dispatch TIDAK selalu cukup.** Popup mission/reward (IconButton/SimpleButton 'OK'/'X') sering abaikan dispatchEvent AS3 — pakai `cdp_mouse.js <cssX> <cssY>`. Hitung koordinat: `getBounds(flashPlayer.stage)` node tombol → `cssX = center.x * layout.scaleX + layout.offsetX`, `cssY = center.y * layout.scaleY + <canvas top offset>` (offset dari `canvas.getBoundingClientRect().y`, ~55). Jangan tebak dari screenshot — hitung dari scene graph, dan koordinat cdp_mouse itu css viewport, bukan px screenshot.
- **PopupContainer.visible=true ≠ popup kebuka.** Setelah popup ditutup, container sering tetap visible dengan isi cuma dim-Shape. Verifikasi popup benar-benar tutup via screenshot+vision atau cek apakah ada child popup aktif — jangan percaya flag.
- **STALL DIAM-DIAM:** log `STARTED` tiap cycle tapi `collected=0` dan `coins` tidak berubah = klik tenggelam (popup menggantung / sesi mati / tab beku). Stall-guard sudah ada di `ct_multi.js` (coins flat 5 cycle tanpa start/collect → exit 3). Kalau guard fire: screenshot + dump PopupContainer, periksa sesi/tab dulu, jangan restart loop mentah. Jangan klaim laju coin/jam dari periode yang stall.

## Verification
- Coins live naik +50 per Fuzzy Dice selesai (regex TextField). XP +5 (baca via vision).
- Rate teoretis per bay ~26-27 job/jam, TAPI throughput nyata multi-bay DIBATASI loop sekuensial (satu popup ditangani per giliran) — bukan jumlah bay × rate. Pengukuran nyata multi-bay: ~1.500 coin/jam, bukan 3.900. Selalu ukur dari delta coins antar jam nyata sebelum mengklaim laju apa pun.
- Log loop tiap cycle: `coins=`, `bays=744:C0,598:C2,...` (cssX:car?state) — pakai ini sebagai status snapshot.
- Setelah patch skill atau ubah script, jangan klaim selesai tanpa jalankan sekali (minimal 1 cycle sukses: STARTED + coins naik).

## Sinkronisasi ke Repo GitHub
- Sumber kebenaran skill ini: `~/.hermes/skills/devops/cartown-autofarm/`. Dua mirror: (A) koleksi `~/Projects/second-brain-2/skills-bundle/cartown-autofarm/` → push ke `github.com/tevepees/second-brain`; (B) portofolio publik standalone `~/Projects/cartown-autofarm/` → `github.com/tevepees/cartown-autofarm` (scrub personal data WAJIB sebelum push).
- Detail perintah sync: lihat `references/github-sync.md`. Intinya: `git pull --rebase` WAJIB sebelum push — remote sering maju dari lokal (auto-sync + commit lain), push tanpa rebase gagal fast-forward.
- **Conflict rebase di vault**: auto-sync antar Mac sering bikin konflik di `open-loops.md` — resolve dengan KEEP BOTH SIDES (hapus marker, pertahankan entri kedua versi), bukan checkout satu sisi (entri ledger dibuang = data hilang). Kalau rebase berhenti berulang di beberapa commit auto-sync, resolve satu per satu dengan `git checkout --ours` (versi yang sudah digabung) + `GIT_EDITOR=true git rebase --continue` sampai selesai. Kalau nyasar ke detached HEAD, `git rebase --abort` lalu cherry-pick commit resolusi ke main.
- Snapshot status jalan (baseline coins/XP, bay aktif) cepat basi — update sesekali, bukan tiap cycle. Procedure & pitfalls = isi jangka panjang, itu yang dijaga mutlak akurat.

## Snapshot Status
- Roadtrip & bay biofuel belum di-inspect (di luar view garage) — minta the owner geser kamera bila perlu dianalisa. Bay restorasi (Woody, opsi Buy All vs Quit) menunggu ACC the owner — quit = irreversible, jangan eksekusi sendiri.
