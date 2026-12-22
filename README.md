# IT StudyDesk — Full-Stack Server (Global Sync)

A shared backend server for **IT StudyDesk** (KITS B.Tech 1st Year IT Class Hub) so that **every note, PDF upload, lab record, and notice added in Admin Login is saved on the server and instantly visible to everyone worldwide**.

## Why the old version didn't sync
Previously, IT StudyDesk ran as a static HTML file that saved changes only inside `localStorage` (your own phone/laptop browser). With this Node.js + Express backend, every admin change is saved centrally in `data/store.json` and uploaded PDFs are stored in `uploads/`.

## Quick Start (Local)
```bash
npm install
npm start
```
Open `http://localhost:3000` in your browser.
- Default Admin Username: `teja`
- Default Admin Password: `kits2026`
(Override via `ADMIN_USERNAME` and `ADMIN_PASSWORD` environment variables on Render, or update them in Admin Settings.)

## Deploy on Render (Web Service)
1. Push all files from this folder to your GitHub repository (`it-studydesk`).
2. On [Render](https://render.com), create a **New → Web Service** (instead of Static Site) connected to that repo.
3. Render automatically reads `render.yaml`:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Every time you sign in as Admin and add/delete a note, PDF, lab, or notice, anyone opening your Render URL from any device or country immediately sees the updated data!

> **Note on Render Free Tier:** Free Web Services reset local disk files when redeployed or restarted after deep sleep. To keep newly uploaded PDFs and notes permanently across redeploys, either attach a **Render Persistent Disk** (mount path `/var/data` and set env var `DATA_DIR=/var/data`) or use the **Backup / Import JSON** buttons in Admin Mode.
