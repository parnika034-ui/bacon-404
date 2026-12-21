# ⚡ BACON_404 — Restore the Deleted Timeline

🎮 **Play Live Now:** [bacon-404.surge.sh](https://bacon-404.surge.sh)

🕹️ **Play on Playgama:** [playgama.ai/play/5xqnqzscpfvuyz](playgama.com/game/5xqnqzscpfvuyz)


**BACON_404** is a fast-paced, 3-level cyberpunk 2D action-platformer built with **React, TypeScript, and HTML5 Canvas**.

During a catastrophic Kernel Purge in *Sector-404*, an accidental `404` deletion command erased **UNIT-00** (your co-pilot) into the void. Fight through three corrupted sectors, unlock upgrades at holographic Weapon Forges, defeat three rogue AI bosses, and trigger the master **`[ ⟲ EXECUTE UNDO ]`** switch to restore the timeline.
---

## 🎮 Live Demo & Android App
* **Play in Browser (Desktop & Mobile):** [bacon-404.surge.sh](https://bacon-404.surge.sh)
* **Install on Mobile:** Open the live link in Chrome/Safari and tap **Add to Home Screen / Install App** for full-screen landscape play.
(attached in releases)
---

## ✨ Key Features

* **3 Distinct Campaign Sectors & Boss Showdowns:**
  * **Level 01 — `GRAVITY FRACTURE`:** Dynamic 45-second world gravity inversion across floor and ceiling decks, Hunter Drones, and boss **`WARDEN.SYS`**.
  * **Level 02 — `CHRONO COLLAPSE`:** Open emerald-gold sky bridges, grounded pouncing Void Stalkers, and boss **`CHRONO-SERAPH`**.
  * **Level 03 — `KERNEL ZERO`:** Crimson-obsidian fortress, phase-dashing Glitch Phantoms, and final boss **`NULL-PRIME`**.
* **Interactive Story & `[ ⟲ EXECUTE UNDO ]` Finale:** Deep-space boot loader, Hero Title Splash, unrolling Cyber-Ancient Data Scroll, and a timeline-restoration reunion ending with `UNIT-00`.
* **Holographic Weapon Forge & Tactical HUD:** Unlock and switch between signature weapons (**Plasma Katana / Singularity Orb**, **Orbit Railgun**, and **Void Vortex Cannon**) using collected Data Shards.
* **Adaptive Desktop & Multi-Touch Mobile UI:** Full keyboard/mouse support on PC alongside ergonomic multi-touch virtual controls (`◀ / ▶`, `ATK`, `JUMP`, `DASH`, `SLOW`, contextual `FORGE`) on mobile devices.
* **Zero-Dependency Web Audio:** Procedural retro-cyber sound effects and synth chimes built with the Web Audio API.

---

## 🛠️ Tech Stack & Development Workflow

* **Frontend & Engine:** React 19, TypeScript, Vite, Tailwind CSS, custom 60 FPS HTML5 Canvas 2D physics & sprite-sheet slicing engine.
* **PWA & Android Packaging:** Web App Manifest, Service Worker offline caching, and Trusted Web Activity (TWA) APK/AAB packaging via PWABuilder.
* **AI-Augmented Engineering Pipeline:** Built in 6 days using **VS Code + Claude**, containerized API routing via **Docker**, and multi-provider LLM failover (**NVIDIA NIM**, **Google AI Studio**) for rapid physics prototyping and UI iteration.

---

## 🚀 Run Locally

```bash
# 1. Clone the repository
git clone https://github.com
cd bacon-404

# 2. Install dependencies
npm install --legacy-peer-deps

# 3. Start local dev server
npm run dev
