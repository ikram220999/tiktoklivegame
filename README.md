# Midnight Hawker

A fixed-camera, rain-soaked Malaysian mamak scene for TikTok LIVE. Comments send toy-like customers to a table with a dish order; repeat commenters keep a favorite seat and receive a gold regular's ticket. Orders animate the matching stall and appear on the in-world ticket rail.

## Run

- Node.js 20+
- `npm install`
- `npm run dev`
- Open the Vite URL (normally `http://localhost:5173`)

Press `~` to open the simulator. Enter a viewer name and comment, then trigger comments, likes, follows, shares, or tiered gifts. Try dish names such as `nasi lemak`, `chicken rice`, `roti canai`, `teh tarik`, `satay`, or `char kway teow`; other comments get a random dish. Shares bring a group, follows add a named table, likes fill the rush meter, and gifts add decorations, unlock stalls, or trigger a major event. Hawker progression is saved in `server/data/hawker-world.json`; the former island save is left untouched. Edit dish keywords, gift tiers, queue limits, and progression thresholds in `server/config/rules.json`; random-event probabilities and the 60–120-second interval are in `server/config/schedule.json`. Keyboard shortcuts: `1` customer, `2`/`3`/`4` gift tiers, `5` rush hour, `R` rain, `C` camera drift, `P` pause.

## TikTok LIVE

The server uses mock events unless `TIKTOK_USERNAME` is set. Copy `.env.example` to `.env`, set the creator username without `@`, and restart:

```powershell
Copy-Item .env.example .env
# Set TIKTOK_USERNAME=your_username in .env
npm run dev
```

The connector is unofficial; the creator must be live. It does not require TikTok login credentials. Review the `tiktok-live-connector` AGPL-3.0-only terms before distribution.

## OBS

Add a Browser Source at `http://localhost:5173/?overlay=1` and set it to 1920 × 1080. For a vertical scene, use a 1080 × 1920 source and `http://localhost:5173/?overlay=1&ratio=9:16`. The simulator is hidden in overlay mode; the connection dot is the only screen-space indicator.
