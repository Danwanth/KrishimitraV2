"""Helpers shared by routers. Keep ownership checks here so every router uses the same rule."""
import io
from datetime import datetime, timezone

from fastapi import HTTPException, UploadFile
from PIL import Image

from .auth import CurrentUser
from .config import get_settings
from .db import get_db

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
CROPS = ["rubber", "pepper", "cardamom", "coffee", "tea", "nutmeg", "coconut"]
BUCKET_LEAF = "leaf-images"
BUCKET_WILDLIFE = "wildlife-snapshots"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_farm_or_404(farm_id: str, user: CurrentUser, write: bool = False) -> dict:
    """Farmers and cooperatives see only their own farms. Officers and admins may read any farm
    but may not modify it (write=True)."""
    rows = get_db().table("farms").select("*").eq("id", farm_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Farm not found")
    farm = rows[0]
    if farm["user_id"] != user.id and (write or not user.is_staff):
        raise HTTPException(status_code=403, detail="This farm belongs to another user")
    return farm


async def read_image(file: UploadFile) -> tuple[bytes, Image.Image]:
    """Validate type and size, then return (raw bytes, RGB PIL image)."""
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Please upload a JPG, JPEG, PNG or WEBP image.")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(data) > get_settings().max_upload_bytes:
        raise HTTPException(status_code=413, detail="Image is larger than %d MB." % get_settings().MAX_UPLOAD_MB)
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except Exception:
        raise HTTPException(status_code=400, detail="Unable to read the uploaded image.")
    return data, image.convert("RGB")


def upload_image(bucket: str, path: str, data: bytes, content_type: str) -> str:
    get_db().storage.from_(bucket).upload(path, data, {"content-type": content_type, "upsert": "true"})
    return path


def signed_url(bucket: str, path: str | None, expires_in: int = 3600) -> str | None:
    if not path:
        return None
    try:
        res = get_db().storage.from_(bucket).create_signed_url(path, expires_in)
        return res.get("signedURL") or res.get("signedUrl")
    except Exception:
        return None
