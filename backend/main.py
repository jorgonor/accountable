"""Accountable backend — FastAPI app.

Mounts all API routers (empty stubs in T1, implemented in T2) and
initialises the database on startup.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from backend.api.activities import router as activities_router
from backend.api.contacts import router as contacts_router
from backend.api.deals import router as deals_router
from backend.api.organizations import router as organizations_router
from backend.database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Accountable", lifespan=lifespan)

app.include_router(organizations_router)
app.include_router(contacts_router)
app.include_router(deals_router)
app.include_router(activities_router)


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok"}
