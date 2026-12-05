# ISTQB Mock Test Platform

A modern, web- and mobile-compatible ISTQB mock test platform built with React, TypeScript, Tailwind CSS, Express, and SQLite (`node:sqlite`).

## Features
- **Google OAuth 2.0 Sign-In** (+ optional local quick access while configuring Google Cloud credentials)
- **Admin Question Studio**:
  - Create, edit, publish/unpublish, and delete chapters
  - Configure per-chapter **mock test timer** (minutes) and pass mark (%)
  - Add/edit/delete individual questions or **bulk upload via CSV / JSON** (sample CSV template included)
  - View student attempt history
- **Student Portal & Timed Exam Runner**:
  - Chapter-wise mock test cards with question count, timer duration, and best score
  - Server-synced live countdown timer with automatic submission on expiry
  - Mobile-friendly question navigator drawer & desktop sidebar palette
  - Instant pass/fail grading and detailed question-by-question explanations

## Getting Started

1. **Install dependencies** (already done if cloned/setup):
   ```bash
   npm install
   ```

2. **Run in development mode** (starts Express API on `:3001` and Vite frontend on `:5173`):
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

3. **Enable Live Google Sign-In** (`.env`):
   - Create an OAuth 2.0 Client ID in [Google Cloud Console](https://console.cloud.google.com/apis/credentials) (Web application).
   - Add Authorized Redirect URI:
     `http://localhost:3001/api/auth/google/callback`
   - Update `.env`:
     ```env
     GOOGLE_CLIENT_ID=your-client-id
     GOOGLE_CLIENT_SECRET=your-client-secret
     ADMIN_EMAILS=your-admin-email@gmail.com
     ```
   - Restart `npm run dev`.
