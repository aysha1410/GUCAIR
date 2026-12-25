# GUCAIR: Global University Consortium of AI Readiness

Full-stack website: Node.js + Express API, vanilla HTML/CSS/JS frontend, JSON-file storage.

## Features
- Member university directory with search and region filter
- 8-question AI readiness assessment, scored on the server (4 pillars: Strategy, Curriculum, Infrastructure, Governance) with a live gauge
- Resources and events
- Membership application and contact forms with validation
- Password-protected admin view (open `/#admin`) for applications, assessments and messages
- Rate limiting, security headers, accessible and responsive UI, dark mode

## Run locally
1. Install Node.js 18 or newer.
2. `cd gucair && npm install`
3. `cp .env.example .env` and edit the values, then export them (or run `ADMIN_PASSWORD=yourpass TOKEN_SECRET=longrandom npm start`).
4. Open http://localhost:3000

## Project structure
- `server.js`: API routes, scoring, auth, storage
- `public/`: `index.html`, `style.css`, `app.js`
- `data/store.json`: created automatically for submissions
- `Dockerfile`: container deploy

## API
| Method | Path | Purpose |
|---|---|---|
| GET | /api/members?q=&region= | List members |
| GET | /api/events, /api/resources | Content lists |
| GET | /api/assessment/questions | Quiz questions |
| POST | /api/assessment | Submit answers, get score |
| POST | /api/join, /api/contact | Save form submissions |
| POST | /api/admin/login | Get admin token (8 hours) |
| GET | /api/admin/data | Admin only |

## Deploy on Render (free, easiest)
1. Push this folder to a GitHub repository.
2. On render.com choose New, then Web Service, and connect the repo.
3. Build command: `npm install`. Start command: `npm start`.
4. Add environment variables `ADMIN_PASSWORD` and `TOKEN_SECRET`.
5. Deploy. Add a Render Disk mounted at `/opt/render/project/src/data` so submissions survive restarts.

Other options: Railway or Fly.io (same steps), or any VPS using `docker build -t gucair . && docker run -p 80:3000 -e ADMIN_PASSWORD=... -e TOKEN_SECRET=... gucair`.

## Before going live
- Replace the demo members, events and resources in `server.js`.
- Set strong `ADMIN_PASSWORD` and `TOKEN_SECRET`. Serve over HTTPS (Render does this automatically).
- For heavy traffic, replace the JSON store with PostgreSQL or MongoDB (only `load` and `save` in `server.js` need to change).
