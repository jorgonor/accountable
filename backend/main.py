"""Accountable backend — FastAPI app.

Serves the JSON API under the /api prefix (the same scheme the frontend uses
for its fetch URLs) and initialises the database on startup. Sample data is
inserted on first start / new database (skipped in test mode so tests manage
their own data).

Every /api route except /api/health requires authentication: a Supabase access
token (verified per ``backend/auth.py``) or, in test mode only
(``ACCOUNTABLE_ENV=test``), the test auth fallback. Outside test mode the
service refuses to start when Supabase is not configured, so a skipped
setting fails the deploy instead of exposing an open API behind a healthy
``/api/health``.
"""

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.api.activities import router as activities_router
from backend.api.audit_log import router as audit_log_router
from backend.api.contacts import router as contacts_router
from backend.api.dashboard import router as dashboard_router
from backend.api.deals import router as deals_router
from backend.api.exchange_rates import router as exchange_rates_router
from backend.api.organizations import router as organizations_router
from backend.api.pipeline import router as pipeline_router
from backend.api.recycle_bin import router as recycle_bin_router
from backend.api.search import router as search_router
from backend.auth import require_supabase_configured
from backend.database import init_db, is_testing
from backend.seed import seed_if_empty


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fail closed before anything is served or seeded: a non-test deployment
    # without Supabase settings must not come up unauthenticated.
    require_supabase_configured()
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
app.include_router(exchange_rates_router, prefix="/api")
app.include_router(audit_log_router, prefix="/api")


@app.get("/api/health", tags=["health"])
def health():
    return {"status": "ok"}


# --- Built frontend (production / Render) -----------------------------------
# On Render there is no Vite dev server: this one service serves the API and
# the built SPA from ``frontend/dist`` (see render.yaml). Locally under
# ``npm run dev`` the dist folder may not exist (or be stale) and Vite serves
# the frontend instead, so mounting is skipped unless an index.html is there.
# ``ACCOUNTABLE_FRONTEND_DIST`` overrides the folder (used by tests).


def frontend_dist_dir() -> Path:
    override = os.getenv("ACCOUNTABLE_FRONTEND_DIST", "").strip()
    if override:
        return Path(override)
    return Path(__file__).resolve().parent.parent / "frontend" / "dist"


def serve_frontend(application: FastAPI) -> None:
    """Mount the built frontend: /assets statically, everything else as the SPA."""
    dist = frontend_dist_dir()
    index = dist / "index.html"
    if not index.is_file():
        return
    assets = dist / "assets"
    if assets.is_dir():
        application.mount("/assets", StaticFiles(directory=assets), name="assets")

    @application.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        # API paths that matched no router are real 404s, not the SPA shell.
        if full_path == "api" or full_path.startswith("api/"):
            return JSONResponse(
                status_code=404,
                content={"detail": "Not Found"},
            )
        return FileResponse(index)


serve_frontend(app)
