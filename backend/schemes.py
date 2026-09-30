import os

from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException
from supabase import create_client


# Load environment variables
load_dotenv()


# Supabase configuration
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")


if not SUPABASE_URL:
    raise RuntimeError("SUPABASE_URL is missing from .env")

if not SUPABASE_SECRET_KEY:
    raise RuntimeError("SUPABASE_SECRET_KEY is missing from .env")


# Create Supabase client
supabase = create_client(
    SUPABASE_URL,
    SUPABASE_SECRET_KEY
)


# Router
router = APIRouter(
    prefix="/api/schemes",
    tags=["Government Schemes"]
)


# ---------------------------------------------------------
# GET ALL ACTIVE GOVERNMENT SCHEMES
# ---------------------------------------------------------
@router.get("/")
def get_schemes():
    try:
        response = (
            supabase
            .table("government_schemes")
            .select("*")
            .eq("is_active", True)
            .order("id")
            .execute()
        )

        return {
            "success": True,
            "count": len(response.data),
            "schemes": response.data
        }

    except Exception as e:
        print("Error fetching schemes:", repr(e))

        raise HTTPException(
            status_code=500,
            detail="Failed to fetch government schemes"
        )


# ---------------------------------------------------------
# GET SCHEMES BY CROP
# Example:
# /api/schemes/by-crop/rubber
# ---------------------------------------------------------
@router.get("/by-crop/{crop}")
def get_schemes_by_crop(crop: str):
    try:
        response = (
            supabase
            .table("government_schemes")
            .select("*")
            .eq("is_active", True)
            .contains("crops", [crop])
            .order("id")
            .execute()
        )

        return {
            "success": True,
            "count": len(response.data),
            "schemes": response.data
        }

    except Exception as e:
        print("Error fetching schemes by crop:", repr(e))

        raise HTTPException(
            status_code=500,
            detail="Failed to fetch schemes for this crop"
        )


# ---------------------------------------------------------
# GET SINGLE SCHEME
# Example:
# /api/schemes/1
# ---------------------------------------------------------
@router.get("/{scheme_id}")
def get_scheme(scheme_id: int):
    try:
        response = (
            supabase
            .table("government_schemes")
            .select("*")
            .eq("id", scheme_id)
            .eq("is_active", True)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=404,
                detail="Government scheme not found"
            )

        return {
            "success": True,
            "scheme": response.data[0]
        }

    except HTTPException:
        raise

    except Exception as e:
        print("Error fetching scheme:", repr(e))

        raise HTTPException(
            status_code=500,
            detail="Failed to fetch government scheme"
        )