import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile

from ..auth import CurrentUser, get_current_user
from ..common import BUCKET_LEAF, get_farm_or_404, read_image, signed_url, upload_image
from ..db import get_db
from ..notify import notify_officers
from ..services import disease_model

router = APIRouter(prefix="/api/disease", tags=["Disease Detection"])
REPORT_COLUMNS = "id,farm_id,user_id,disease_id,predicted_class,confidence,status,top_predictions,image_path,officer_notes,officer_disease_id,reviewed_at,created_at"
GENERIC_ADVICE = "No treatment entry exists for this result yet. Please contact your Krishi Bhavan."


def _catalog_by_key(keys: list[str]) -> dict:
    rows = get_db().table("disease_catalog").select("*").in_("class_key", keys).execute().data if keys else []
    return {r["class_key"]: r for r in rows}


def _display_name(class_key: str, catalog: dict) -> str:
    if class_key in catalog:
        return catalog[class_key]["disease_name"]
    return class_key.split("__")[-1].replace("_", " ").capitalize()


def _with_urls(report: dict) -> dict:
    report["image_url"] = signed_url(BUCKET_LEAF, report.pop("image_path", None))
    return report


@router.get("/model")
def model_status(_: CurrentUser = Depends(get_current_user)):
    return {"success": True, **disease_model.model_info()}


@router.post("/predict")
async def predict_disease(file: UploadFile = File(...), farm_id: str | None = Form(default=None),
                          user: CurrentUser = Depends(get_current_user)):
    farm = get_farm_or_404(farm_id, user, write=True) if farm_id else None
    data, image = await read_image(file)
    try:
        result = disease_model.classify(image, farm["crop_type"] if farm else None)
    except disease_model.DiseaseModelUnavailable as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        print("Disease prediction error:", repr(e))
        raise HTTPException(status_code=500, detail="Failed to process disease prediction.")
    catalog = _catalog_by_key([p["class_key"] for p in result["top_predictions"]])
    entry = catalog.get(result["class_key"])
    for p in result["top_predictions"]:
        p["class_name"] = _display_name(p["class_key"], catalog)
    report_id = None
    if farm:
        report_id = str(uuid.uuid4())
        ext = {"image/png": "png", "image/webp": "webp"}.get(file.content_type, "jpg")
        path = upload_image(BUCKET_LEAF, "%s/%s/%s.%s" % (user.id, farm["id"], report_id, ext), data, file.content_type)
        get_db().table("disease_reports").insert({
            "id": report_id, "farm_id": farm["id"], "user_id": user.id, "disease_id": entry["id"] if entry else None,
            "predicted_class": result["class_key"], "confidence": result["confidence"], "status": result["status"],
            "top_predictions": result["top_predictions"], "image_path": path}).execute()
        if result["status"] == "referred":
            notify_officers(farm["district"], kind="disease", title="Leaf photo needs review",
                            body="A %s leaf photo from %s could not be diagnosed with confidence (%.0f%%)." % (farm["crop_type"], farm["district"], result["confidence"]),
                            severity="warning", ref_table="disease_reports", ref_id=report_id,
                            dedupe_key="disease_referred:%s" % report_id)
    referred = result["status"] == "referred"
    return {
        "success": True, "filename": file.filename, "report_id": report_id, "status": result["status"],
        "prediction": _display_name(result["class_key"], catalog), "class_key": result["class_key"],
        "class_index": result["class_index"], "confidence": result["confidence"],
        "top_predictions": result["top_predictions"], "model_kind": result["model_kind"],
        "is_healthy": bool(entry and entry["is_healthy"]),
        "treatment": None if referred else {
            "symptoms": entry["symptoms"] if entry else None,
            "treatment": entry["treatment"] if entry else GENERIC_ADVICE,
            "prevention": entry["prevention"] if entry else None},
        "message": ("The photo could not be diagnosed with enough confidence. It has been sent to an agricultural officer for review."
                    if referred and farm else
                    "The photo could not be diagnosed with enough confidence. Select a farm and upload again to send it to an officer."
                    if referred else "Diagnosis complete."),
    }


@router.get("/reports")
def list_reports(farm_id: str, limit: int = Query(default=30, ge=1, le=100), user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user)
    rows = get_db().table("disease_reports").select(REPORT_COLUMNS).eq("farm_id", farm_id).order("created_at", desc=True).limit(limit).execute().data
    return {"success": True, "count": len(rows), "reports": [_with_urls(r) for r in rows]}


@router.get("/reports/{report_id}")
def get_report(report_id: str, user: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("disease_reports").select(REPORT_COLUMNS).eq("id", report_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Disease report not found")
    report = rows[0]
    if report["user_id"] != user.id and not user.is_staff:
        raise HTTPException(status_code=403, detail="This report belongs to another user")
    final_id = report["officer_disease_id"] or report["disease_id"]
    cat = get_db().table("disease_catalog").select("*").eq("id", final_id).limit(1).execute().data if final_id else []
    return {"success": True, "report": _with_urls(report), "catalog_entry": cat[0] if cat else None}


@router.get("/catalog")
def list_catalog(crop_type: str | None = None, _: CurrentUser = Depends(get_current_user)):
    q = get_db().table("disease_catalog").select("*").order("crop_type").order("disease_name")
    if crop_type:
        q = q.eq("crop_type", crop_type)
    rows = q.execute().data
    return {"success": True, "count": len(rows), "catalog": rows}
