"""Accountable backend — FastAPI app.

Mounts all API routers and initialises the database on startup. Sample data is
inserted on first start / new database (skipped in test mode so tests manage
their own data).
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from backend.api.activities import router as activities_router
from backend.api.contacts import router as contacts_router
from backend.api.dashboard import router as dashboard_router
from backend.api.deals import router as deals_router
from backend.api.organizations import router as organizations_router
from backend.api.pipeline import router as pipeline_router
from backend.api.recycle_bin import router as recycle_bin_router
from backend.database import init_db, is_testing
from backend.seed import seed_if_empty


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    if not is_testing():
        seed_if_empty()
    yield


app = FastAPI(title="Accountable", lifespan=lifespan)

app.include_router(organizations_router)
app.include_router(contacts_router)
app.include_router(deals_router)
app.include_router(activities_router)
app.include_router(dashboard_router)
app.include_router(pipeline_router)
app.include_router(recycle_bin_router)


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok"}
