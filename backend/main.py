"""Accountable backend — FastAPI app.

Serves the JSON API under the /api prefix (the same scheme the frontend uses
for its fetch URLs) and initialises the database on startup. Sample data is
inserted on first start / new database (skipped in test mode so tests manage
their own data).

Every /api route except /api/health requires authentication: a Supabase access
token (verified per ``backend/auth.py``) or, in test mode / when Supabase is
not configured, the test auth fallback.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.activities import router as activities_router
from backend.api.contacts import router as contacts_router
from backend.api.dashboard import router as dashboard_router
from backend.api.deals import router as deals_router
from backend.api.organizations import router as organizations_router
from backend.api.pipeline import router as pipeline_router
from backend.api.recycle_bin import router as recycle_bin_router
from backend.api.search import router as search_router
from backend.database import init_db, is_testing
from backend.seed import seed_if_empty


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    if not is_testing():
        seed_if_empty()
    yield


app = FastAPI(title="Accountable", lifespan=lifespan)

# The frontend dev server (Vite, port 5173) calls this backend (port 5174)
# cross-origin now that the Vite proxy is gone, so allow its origins. The app
# authenticates with Bearer tokens (no cookies/credentials), so methods and
# headers are unrestricted.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(organizations_router, prefix="/api")
app.include_router(contacts_router, prefix="/api")
app.include_router(deals_router, prefix="/api")
app.include_router(activities_router, prefix="/api")
app.include_router(search_router, prefix="/api")
app.include_router(dashboard_router, prefix="/api")
app.include_router(pipeline_router, prefix="/api")
app.include_router(recycle_bin_router, prefix="/api")


@app.get("/api/health", tags=["health"])
def health():
    return {"status": "ok"}
