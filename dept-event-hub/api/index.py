from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.routers import admin, certificates, checkin, exports, hackathon, notifications, payments

app = FastAPI(
    title="DeptEventHub API",
    version="2.0.0",
    description="Real-time college department event & hackathon management backend (Vercel Python FastAPI)",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(admin.router)
app.include_router(payments.router)
app.include_router(notifications.router)
app.include_router(checkin.router)
app.include_router(certificates.router)
app.include_router(exports.router)
app.include_router(hackathon.router)


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "DeptEventHub FastAPI"}
