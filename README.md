# IT StudyDesk — Full-Stack Student Learning Hub

This repository contains the live full-stack IT StudyDesk app for students.

## Features
- Student dashboard and subject-wise study library
- Notes, PDFs, lab records, study guidance, notices and schedules
- Search, PDF preview/download and bookmarks
- Admin login, upload and management tools
- Shared server API so changes can sync across student devices
- Backup export/import

## Run locally
```bash
npm install
npm start
```
Open `http://localhost:3000`.

## Admin login
The initial local defaults are username `teja` and password `kits2026`. Change these immediately in the Admin Settings after signing in. On Render, set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `SESSION_SECRET` as environment variables. Never reuse the starter password for a public deployment.

## Deploy on Render
Create or connect a **Web Service** to this repository:
- Build command: `npm install`
- Start command: `npm start`
- Runtime: Node
- Health check path: `/api/health`

The server serves the full API-connected app from `public/index.html`. The root `index.html` is the development/source copy; the deployed page is `public/index.html`.

## File persistence
The default local JSON store and uploads live under `data/`. Render's ephemeral filesystem can lose uploaded files or data after restarts/redeploys. For durable uploads and data, attach a persistent disk mounted at `/var/data` and set `DATA_DIR=/var/data`, or migrate storage to a managed database/object-storage service.
