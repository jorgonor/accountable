"""Accountable backend package."""

from pathlib import Path

from dotenv import load_dotenv

# Load the repo-root .env — the same file Vite loads for the frontend via
# envDir: '../' in frontend/vite.config.ts — so settings such as SUPABASE_URL
# reach the backend under `npm run dev` too. Variables already set in the
# process environment win (load_dotenv does not override by default), so
# tests and CI can still supply their own values. A missing .env is a no-op.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")
