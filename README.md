# IT StudyDesk — KITS B.Tech IT Class Hub (Full-Stack Server)

Full-stack Node.js + Express web application for **KKR & KSR Institute of Technology and Sciences (KITS), Vinjanampadu, Guntur** — created by **Donepudi Teja**.

## Features
- **Public Student Hub (No Login Required):** Students can browse all 9 subjects, open and download PDFs directly in-browser (PDF.js viewer + New Tab + Download), search lab manual experiments, bookmark notes locally, and track exam preparation checklists.
- **Separate Admin Login (From Anywhere):** Sign in with your Admin Username & Password via the **Admin Login** button or by visiting `/admin` directly (`https://your-site.onrender.com/admin`).
- **Admin-Only Controls (Server-Protected):**
  - Upload real PDF files (up to 25 MB) directly to any subject
  - Delete notes/PDFs (automatically removes uploaded PDF from disk)
  - Post and delete class notices
  - Add, update status, and delete lab record milestones
  - Export and restore full hub JSON backups
- **Pre-loaded Lab Manuals Included:**
  - `uploads/AI-TOOLS-LAB-MANUAL.pdf` (41 pages, 20 experiments — under **AI Tools Workshop & Lab**)
  - `uploads/IT-Work-Shop-Record-1.pdf` (100 pages, 15 KITS R23 experiments — under **Information Technology Workshop**)

## Folder Structure
```text
it-studydesk-server/
├── server.js          # Express backend, HMAC cookie admin auth, Multer PDF uploads, REST API
├── package.json       # Node dependencies (express, multer, dotenv)
├── .env.example       # Sample environment variables (copy to .env)
├── render.yaml        # Render.com one-click deployment blueprint
├── data/
│   └── hub-data.json  # Persistent JSON database (notes, guides, labs, notices)
├── uploads/           # Real uploaded PDF files served at /uploads/<file>
│   ├── AI-TOOLS-LAB-MANUAL.pdf
│   └── IT-Work-Shop-Record-1.pdf
└── public/
    ├── index.html     # Full colorful IT StudyDesk web app (Student + Admin UI)
    └── icon.png       # App icon
```

## Run Locally
1. Install Node.js 18+ if not already installed.
2. Open a terminal in `it-studydesk-server/`:
   ```bash
   cp .env.example .env
   npm install
   npm start
   ```
3. Open `http://localhost:3000` in your browser.
4. Click **Admin Login** (or visit `http://localhost:3000/admin`) and sign in with the credentials from your `.env` file (default in `.env.example`: `tejaadmin` / `ChangeMe@Kits2026`).

## Deploy Live on Render.com (Free)
1. Push this folder to a GitHub repository.
2. Go to [Render Dashboard](https://dashboard.render.com/) → **New +** → **Web Service** → connect your repo.
3. Render automatically reads `render.yaml` (or set **Build Command**: `npm install`, **Start Command**: `npm start`).
4. Under **Environment Variables**, set:
   - `ADMIN_USERNAME` (e.g., `tejaadmin`)
   - `ADMIN_PASSWORD` (choose a strong private password)
   - `SESSION_SECRET` (any long random string)
5. Click **Deploy Web Service**. Your public student hub is live at `https://<your-app>.onrender.com`, and you can sign in as Admin from anywhere at `https://<your-app>.onrender.com/admin`.

> **Note on Render Free Tier Storage:** Render's free tier resets the local filesystem when the service redeploys. Pre-loaded PDFs committed inside `uploads/` and `data/hub-data.json` are always preserved. For permanent runtime uploads across redeploys, attach a Render Persistent Disk mounted at `/opt/render/project/src/storage` (or use the built-in **Export Backup** JSON button before redeploying).

## API Endpoints
| Method | Route | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check |
| `GET` | `/api/hub` | Public | Fetch all notes, guides, labs, notices & auth status |
| `GET` | `/uploads/:file` | Public | View PDF inline (`?download=1` forces download) |
| `POST` | `/api/admin/login` | Public | Sign in with `{ username, password }` (sets HttpOnly cookie) |
| `POST` | `/api/admin/logout` | Public | Clear admin session cookie |
| `GET` | `/api/admin/me` | Public | Check current admin login status |
| `POST` | `/api/notes` | **Admin** | Upload PDF (`multipart/form-data`) or add resource link |
| `DELETE` | `/api/notes/:id` | **Admin** | Delete note and remove its uploaded PDF file |
| `POST` | `/api/notices` | **Admin** | Post a class notice |
| `DELETE` | `/api/notices/:id` | **Admin** | Delete a class notice |
| `POST` | `/api/labs` | **Admin** | Add a lab experiment item |
| `PATCH` | `/api/labs/:id` | **Admin** | Update lab status (`Pending` / `In Progress` / `Done`) |
| `DELETE` | `/api/labs/:id` | **Admin** | Delete a lab item |
| `GET` | `/api/backup` | **Admin** | Download full JSON backup |
| `POST` | `/api/restore` | **Admin** | Restore hub JSON backup |
