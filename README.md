# CloudDrive

A production-ready cloud file management workspace inspired by Google Drive with real file uploads, folder organization, instant previews, granular link & email sharing, trash recovery, global search, and storage analytics.

## Runtime Architecture
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Zustand, TanStack Query, Zod, Framer Motion, Recharts, Sonner, Lucide React
- **Backend**: Express (`server.ts`) with Firebase ID token verification (`verifyIdToken`), private file storage (`uploads/`), and short-lived HMAC-SHA256 signed preview/download URLs
- **Auth & Database**: Firebase Authentication (Google Sign-In) + Cloud Firestore (`firestore.rules` + `firebase-blueprint.json`)

## Local Development
```bash
npm install
npm run dev
```
The server starts on `http://localhost:3000`.

## Environment Variables
Copy `.env.example` and configure as needed:
- `STORAGE_SIGNING_SECRET`: Optional 32+ char secret for signing temporary file URLs (auto-generated in memory if omitted).
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: Reference placeholders for external Supabase deployments.

## External Supabase SQL Setup
A reference PostgreSQL migration with Row Level Security policies is included at `supabase/migrations/001_initial_schema.sql`.
Create a **private** Storage bucket named `drive-files`, enforce per-user folder prefixes (`<user_id>/*`), and issue signed URLs server-side rather than exposing public bucket URLs.
