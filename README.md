# FRESNEL THEODOLITE – Beacon Prism Simulation

A complete, playable 2D coastal lighthouse simulation game built with **HTML5 Canvas**, **ES6+ JavaScript**, **Node.js / Express**, and **MySQL** (with automatic `localStorage` fallback when the backend or database is unavailable).

## Features

- **Theodolite Aiming System:** Rotate smoothly (`A`/`D` or mouse drag), fine-tune elevation/vernier pitch (`W`/`S`), and click beacon nodes directly.
- **Laser Viaduct Construction:** Align the sighting ray to beacon prisms and press `SPACE` (or click **FIRE LASER**) to lock them and ignite glowing straight laser viaducts across rocky chasms.
- **Level 1 – Lighthouse Calibration:** Single-screen coastal tutorial with two beacon nodes, a central theodolite pier, animated ocean waves, and no refraction fog.
- **Level 2 – Sea-Fog Navigation:** Three chasms, four beacon nodes (`A–B–C–D`), repositionable theodolite survey pads (`Q`/`E` or click pad), moving **sea-fog refraction bands** that bend the laser ray, rotating **lighthouse spotlight cone** darkness mask, countdown timer, and rising fog intensity meter.
- **Procedural Audio:** Web Audio API ocean ambience, dial ticks, lock chimes, foghorn warning, victory chord, and failure tone with mute/volume controls.
- **Full Game States:** Main Menu, Level Selection, How to Play, Sound Settings, Leaderboard, Gameplay (Level 1 & Level 2), Pause, Level Complete, Game Over, and Instant Restart.
- **Backend & Database:** Express REST API with MySQL (`fresnel_theodolite`) schema for players, level progress, and high scores, gracefully falling back to `localStorage` offline.

## Project Structure

```text
fresnel-theodolite/
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── js/
│       ├── main.js
│       ├── game.js
│       ├── player.js
│       ├── theodolite.js
│       ├── laser.js
│       ├── beacon.js
│       ├── fog.js
│       ├── levels.js
│       ├── collision.js
│       ├── hud.js
│       └── audio.js
├── backend/
│   ├── server.js
│   ├── config/
│   │   └── database.js
│   ├── controllers/
│   │   └── gameController.js
│   ├── models/
│   │   └── gameModel.js
│   ├── routes/
│   │   ├── playerRoutes.js
│   │   ├── scoreRoutes.js
│   │   └── levelRoutes.js
│   └── database/
│       └── schema.sql
├── assets/
│   ├── images/
│   ├── audio/
│   └── sprites/
├── .env.example
├── package.json
└── README.md
```

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure MySQL (Optional)
Create the database and tables using the provided schema:
```bash
mysql -u root -p < backend/database/schema.sql
```
Copy `.env.example` to `.env` and update your MySQL credentials if needed:
```env
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=fresnel_theodolite
```
> If MySQL is not running, the server still starts cleanly and the game automatically uses `localStorage` to save progress and leaderboard scores.

### 3. Run the Game
```bash
npm start
```
Open **http://localhost:3000** in your browser.

## Controls

| Action | Keyboard | Mouse / Touch |
|---|---|---|
| Rotate Theodolite | `A` / `D` or `←` / `→` | Click & drag on canvas / ◀ ▶ |
| Fine Aim / Vernier | `W` / `S` or `↑` / `↓` | ▲ ▼ buttons |
| Select Beacon Node | — | Click beacon prism |
| Reposition Pad (Level 2) | `Q` / `E` / `Tab` | Click survey pad or HUD button |
| Activate Laser | `SPACE` | **FIRE LASER** / **ACTIVATE** |
| Reset Level | `R` | `↻` button |
| Pause / Resume | `ESC` | `❚❚` button |

## REST API Endpoints

- `GET /api/health` – Server and MySQL connection status
- `POST /api/players` – Create or retrieve a player (`{ username }`)
- `GET /api/players/:id` – Get player info and level progress
- `GET /api/levels/:playerId` – Retrieve player level progress
- `POST /api/levels/progress` – Upsert level completion status, best score, and time
- `POST /api/scores` – Record a completed score
- `GET /api/scores/leaderboard` – Fetch top scores (supports `?level_id=1&limit=10`)
