import uuid
from datetime import datetime, timezone
from pathlib import Path

import cv2
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import database
import inference
from schemas import AppConfig, OverrideRequest, ScanRecord

BACKEND_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = BACKEND_DIR / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)

# plain language gloss for each severity grade, shown to the user instead
# of the terse dataset label
DESCRIPTIONS = {
    "no dr": "No signs of diabetic retinopathy were detected in this image.",
    "mild": "Findings consistent with mild non proliferative diabetic retinopathy.",
    "moderate": "Findings consistent with moderate non proliferative diabetic retinopathy.",
    "severe": "Findings consistent with severe non proliferative diabetic retinopathy.",
    "proliferative": "Findings consistent with proliferative diabetic retinopathy, "
    "the most advanced stage.",
}

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".webp"}

app = FastAPI(title="Diabetic Retinopathy Severity API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")

database.init_db()


def _to_record(row: dict) -> dict:
    row = dict(row)
    row["image_url"] = f"/uploads/{row.pop('image_filename')}"
    gradcam_filename = row.pop("gradcam_filename", None)
    row["gradcam_url"] = f"/uploads/{gradcam_filename}" if gradcam_filename else None
    return row


@app.get("/api/config", response_model=AppConfig)
def get_config():
    return {"labels": inference.LABELS, "descriptions": DESCRIPTIONS}


@app.post("/api/scans", response_model=ScanRecord)
async def create_scan(
    patient_name: str = Form(...),
    date_of_birth: str = Form(...),
    patient_note: str = Form(""),
    image: UploadFile = File(...),
):
    patient_name = patient_name.strip()
    date_of_birth = date_of_birth.strip()
    patient_note = patient_note.strip()

    if not patient_name:
        raise HTTPException(status_code=400, detail="Patient name is required.")
    if not date_of_birth:
        raise HTTPException(status_code=400, detail="Date of birth is required.")

    extension = Path(image.filename or "").suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Please upload an image file (JPG, PNG, BMP, TIFF or WEBP).",
        )

    stored_filename = f"{uuid.uuid4().hex}{extension}"
    stored_path = UPLOADS_DIR / stored_filename

    contents = await image.read()
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    with open(stored_path, "wb") as fh:
        fh.write(contents)

    try:
        result = inference.predict(stored_path)
    except inference.PredictionError as exc:
        stored_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        stored_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail="Something went wrong while analysing this image. Please try again.",
        ) from exc

    gradcam_filename = None
    gradcam_image = result.get("gradcam_image")
    if gradcam_image is not None:
        gradcam_filename = f"{uuid.uuid4().hex}_gradcam.png"
        gradcam_bgr = cv2.cvtColor(gradcam_image, cv2.COLOR_RGB2BGR)
        cv2.imwrite(str(UPLOADS_DIR / gradcam_filename), gradcam_bgr)

    created_at = datetime.now(timezone.utc).isoformat()
    record = database.create_scan(
        patient_name=patient_name,
        date_of_birth=date_of_birth,
        patient_note=patient_note or None,
        image_filename=stored_filename,
        gradcam_filename=gradcam_filename,
        predicted_label=result["predicted_label"],
        confidence=result["confidence"],
        probabilities=result["probabilities"],
        created_at=created_at,
    )
    return _to_record(record)


@app.get("/api/scans", response_model=list[ScanRecord])
def get_scans():
    return [_to_record(row) for row in database.list_scans()]


@app.get("/api/scans/{scan_id}", response_model=ScanRecord)
def get_scan(scan_id: int):
    record = database.get_scan(scan_id)
    if not record:
        raise HTTPException(status_code=404, detail="Scan not found.")
    return _to_record(record)


@app.post("/api/scans/{scan_id}/override", response_model=ScanRecord)
def override_scan(scan_id: int, body: OverrideRequest):
    override_label = body.override_label.strip().lower()
    override_note = body.override_note.strip()

    if override_label not in inference.LABELS:
        raise HTTPException(status_code=400, detail="Not a recognised severity grade.")
    if not override_note:
        raise HTTPException(
            status_code=400, detail="Please explain why you are overriding this result."
        )

    override_at = datetime.now(timezone.utc).isoformat()
    record = database.set_override(scan_id, override_label, override_note, override_at)
    if not record:
        raise HTTPException(status_code=404, detail="Scan not found.")
    return _to_record(record)
