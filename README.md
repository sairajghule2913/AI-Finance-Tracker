# AI Finance Tracker

A full-stack personal finance tracker built with React, Node.js, Express, and Supabase (PostgreSQL).

## Features
- User signup & login with JWT authentication
- Add, edit, and delete income and expense transactions
- Search and filter transactions by type, keyword, and month
- Monthly budget limit with live progress tracking
- Visual charts for category expenses and monthly income vs. expense
- AI Financial Assistant for spending insights, Q&A, and auto-categorization (uses Gemini API if configured, with smart built-in analysis fallback)
- Export transactions to CSV

## Tech Stack
- **Frontend:** React, Vite, CSS
- **Backend:** Node.js, Express, JWT, bcryptjs
- **Database:** Supabase (PostgreSQL)

## Run Locally

1. **Supabase database setup:**
   - Create a free project on [Supabase](https://supabase.com)
   - Open **SQL Editor** and run the SQL in `server/schema.sql`

2. **Backend setup:**
   ```bash
   cd server
   npm install
   cp .env.example .env
   # Add SUPABASE_URL, SUPABASE_KEY, and JWT_SECRET in .env
   npm run dev
   ```

3. **Frontend setup:**
   ```bash
   cd client
   npm install
   npm run dev
   ```
