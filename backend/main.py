from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from schemes import router as schemes_router
from disease import router as disease_router
import os


# Load environment variables from .env
load_dotenv()


app = FastAPI(
    title="KrishiMitra API",
    description="Backend API for KrishiMitra",
    version="1.0.0"
)


# Allow React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# -------------------------
# Basic routes
# -------------------------

@app.get("/")
def root():
    return {
        "message": "KrishiMitra API is running"
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "service": "KrishiMitra Backend"
    }


# -------------------------
# Supabase connection test
# -------------------------

@app.get("/api/test-supabase")
def test_supabase():
    return {
        "url_loaded": bool(os.getenv("SUPABASE_URL")),
        "key_loaded": bool(os.getenv("SUPABASE_SECRET_KEY"))
    }


# -------------------------
# Government Schemes API
# -------------------------

app.include_router(schemes_router)
app.include_router(disease_router)