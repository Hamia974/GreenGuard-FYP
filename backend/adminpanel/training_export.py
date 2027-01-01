"""Export stored leaf and soil tests as a folder for relabelling and retraining.

Read-only: it reads Prediction and Module2Analysis rows (and the leaf photos
in storage) and writes a folder on this computer. Nothing in the database or
in storage is changed. See the export_training_data management command.

The folder holds farmers' photos and answers: keep it private and never
commit it (backend/exports/ is in .gitignore).
"""

from __future__ import annotations

import csv
import json
import logging
import os
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from module2.models import Module2Analysis
from predictions.models import Prediction

logger = logging.getLogger(__name__)

NUTRIENTS = ("nitrogen", "phosphorus", "potassium", "magnesium", "zinc", "boron")

LEAF_COLUMNS = [
    "prediction_id",
    "created_at",
    "farm_id",
    "status",
    "crop_source",
    "detected_crop",
    "top1_class",
    "top1_confidence",
    "top2_class",
    "top2_confidence",
    "top3_class",
    "top3_confidence",
    "warnings",
    "model_version",
    "image_file",
    # Left empty, for whoever checks the photo.
    "confirmed_class",
    "reviewer_notes",
]

SOIL_LEAD_COLUMNS = ["analysis_id", "created_at", "farm_id", "crop_supported"]
SOIL_RESULT_COLUMNS = [
    *(f"{name}_{part}" for name in NUTRIENTS for part in ("level", "confidence")),
    "overall_nutrient_health",
    "anomaly_score",
    "typicality_flag",
    "model_version",
]
# Left empty, for a lab test's results.
SOIL_LAB_COLUMNS = [*(f"lab_{name}" for name in NUTRIENTS), "lab_notes"]

README = """GreenGuard training data export
================================

Made by: python manage.py export_training_data
Dates:   {since} to {until} (UTC)

This folder holds farmers' leaf photos and soil answers. Keep it private:
do not upload it to GitHub or share it outside the project team.

leaf/leaf_tests.csv   one row per leaf test, the ones most worth checking first
                      (the model was unsure, then lowest confidence).
leaf/images/          the photos, named <prediction_id>.<ext> (image_file column).
  top1..top3          what the model answered, with its confidence (0 to 1).
  status              "ok", or "uncertain" when the model was not sure.
  crop_source         "user" if the farmer picked the crop, "model" if not.
  confirmed_class     EMPTY: an expert writes the real class here, in the same
                      form as top1_class (for example wheat_yellow_rust).

soil/soil_tests.csv   one row per soil test: every answer the farmer gave
                      (symptom_* columns are true/false), then the model's
                      risk level and confidence for each nutrient.
  typicality_flag     "atypical" rows come first: answers unlike the training data.
  lab_*               EMPTY: the real levels from a lab soil test, when there is one.

summary.json          counts, the share of unsure leaf tests and the model versions.
"""


@dataclass
class ExportResult:
    folder: Path
    leaf_rows: int = 0
    images_saved: int = 0
    image_errors: int = 0
    soil_rows: int = 0
    summary: dict = field(default_factory=dict)


def leaf_row(prediction_id: str, created_at: datetime, farm_id: str, module1: dict) -> dict:
    """One CSV row from a stored Module 1 result (the image column is filled in later)."""
    top3 = module1.get("top3") or []
    row = {
        "prediction_id": prediction_id,
        "created_at": created_at.isoformat(),
        "farm_id": farm_id,
        "status": module1.get("status", ""),
        "crop_source": module1.get("crop_source", ""),
        "detected_crop": module1.get("detected_crop", ""),
        "warnings": ";".join(module1.get("warnings") or []),
        "model_version": module1.get("model_version", ""),
        "image_file": "",
        "confirmed_class": "",
        "reviewer_notes": "",
    }
    for rank in range(3):
        item = top3[rank] if rank < len(top3) and isinstance(top3[rank], dict) else {}
        row[f"top{rank + 1}_class"] = item.get("class_id", "")
        confidence = item.get("confidence")
        row[f"top{rank + 1}_confidence"] = "" if confidence is None else round(float(confidence), 4)
    return row


def review_order(row: dict) -> tuple:
    """Unsure answers first, then the least confident, so experts check the useful ones first."""
    confidence = row["top1_confidence"]
    return (
        row["status"] != "uncertain",
        confidence if confidence != "" else -1.0,
        row["created_at"],
    )


def flatten_request(request: dict) -> dict:
    """The farmer's answers as flat columns; the symptoms become symptom_<name> = true/false."""
    flat = {}
    for key, value in request.items():
        if key == "symptoms" and isinstance(value, dict):
            for symptom, present in value.items():
                flat[f"symptom_{symptom}"] = bool(present)
        elif isinstance(value, (dict, list)):
            flat[key] = json.dumps(value, ensure_ascii=False)
        else:
            flat[key] = value
    return flat


def soil_result_columns(response: dict) -> dict:
    """The model's answer as flat columns (empty when the crop was not supported)."""
    module2a = response.get("module2a") or {}
    typicality = module2a.get("input_typicality") or {}
    row = {
        "overall_nutrient_health": module2a.get("overall_nutrient_health", ""),
        "anomaly_score": typicality.get("anomaly_score", ""),
        "typicality_flag": typicality.get("flag", ""),
        "model_version": module2a.get("model_version") or response.get("module2a_model_version", ""),
    }
    for name in NUTRIENTS:
        risk = module2a.get(f"{name}_risk") or {}
        row[f"{name}_level"] = risk.get("level", "")
        row[f"{name}_confidence"] = risk.get("confidence", "")
    return row


def _write_csv(path: Path, columns: list[str], rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    # utf-8-sig so Excel opens it correctly.
    with path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def _save_image(prediction: Prediction, images_dir: Path) -> str:
    """Copies one leaf photo out of storage; returns its file name, or "" if it could not be read."""
    if not prediction.uploaded_image:
        return ""
    extension = os.path.splitext(prediction.uploaded_image.name)[1].lower() or ".jpg"
    name = f"{prediction.id}{extension}"
    try:
        with prediction.uploaded_image.storage.open(prediction.uploaded_image.name, "rb") as source:
            (images_dir / name).write_bytes(source.read())
    except FileNotFoundError:
        # Usually a test from before photos were kept in Supabase Storage.
        logger.warning("Photo of prediction %s is not in storage", prediction.id)
        return ""
    except Exception:  # noqa: BLE001 -- one unreadable photo must not stop the export
        logger.warning("Could not read the photo of prediction %s", prediction.id, exc_info=True)
        return ""
    return name


def export_leaf(since, until, folder: Path, *, images: bool, limit: int | None, result: ExportResult) -> list[dict]:
    predictions = list(
        Prediction.objects.filter(created_at__gte=since, created_at__lt=until)
        .exclude(prediction_status=Prediction.Status.FAILED)
        .only("id", "created_at", "farm", "uploaded_image", "prediction_report")
    )
    by_id = {}
    rows = []
    for prediction in predictions:
        module1 = (prediction.prediction_report or {}).get("module1")
        if not isinstance(module1, dict) or "top3" not in module1:
            continue  # not a Module 1 result (old Fusion-era rows)
        rows.append(leaf_row(str(prediction.id), prediction.created_at, str(prediction.farm_id), module1))
        by_id[str(prediction.id)] = prediction
    rows.sort(key=review_order)
    if limit:
        rows = rows[:limit]

    if images and rows:
        images_dir = folder / "leaf" / "images"
        images_dir.mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(max_workers=8) as pool:
            names = pool.map(lambda row: _save_image(by_id[row["prediction_id"]], images_dir), rows)
            for row, name in zip(rows, names):
                row["image_file"] = f"images/{name}" if name else ""
                if name:
                    result.images_saved += 1
                else:
                    result.image_errors += 1

    _write_csv(folder / "leaf" / "leaf_tests.csv", LEAF_COLUMNS, rows)
    result.leaf_rows = len(rows)
    return rows


def export_soil(since, until, folder: Path, *, limit: int | None, result: ExportResult) -> list[dict]:
    analyses = Module2Analysis.objects.filter(created_at__gte=since, created_at__lt=until).order_by("-created_at")
    rows = []
    answer_columns: list[str] = []
    for analysis in analyses:
        answers = flatten_request(analysis.request_payload or {})
        for key in answers:
            if key not in answer_columns:
                answer_columns.append(key)
        rows.append(
            {
                "analysis_id": str(analysis.id),
                "created_at": analysis.created_at.isoformat(),
                "farm_id": str(analysis.farm_id),
                "crop_supported": analysis.crop_supported,
                **answers,
                **soil_result_columns(analysis.response_payload or {}),
                **{column: "" for column in SOIL_LAB_COLUMNS},
            }
        )
    # Answers unlike the training data first; newest first within each group.
    rows.sort(key=lambda row: row.get("typicality_flag") != "atypical")
    if limit:
        rows = rows[:limit]
    symptoms = sorted(column for column in answer_columns if column.startswith("symptom_"))
    answers_in_order = [column for column in answer_columns if not column.startswith("symptom_")] + symptoms
    _write_csv(
        folder / "soil" / "soil_tests.csv",
        SOIL_LEAD_COLUMNS + answers_in_order + SOIL_RESULT_COLUMNS + SOIL_LAB_COLUMNS,
        rows,
    )
    result.soil_rows = len(rows)
    return rows


def summarise(leaf_rows: list[dict], soil_rows: list[dict], since, until) -> dict:
    unsure = sum(1 for row in leaf_rows if row["status"] == "uncertain")
    return {
        "since": since.isoformat(),
        "until": until.isoformat(),
        "leaf": {
            "tests": len(leaf_rows),
            "uncertain": unsure,
            "uncertain_share": round(unsure / len(leaf_rows), 4) if leaf_rows else None,
            "by_crop": dict(Counter(row["detected_crop"] or "unknown" for row in leaf_rows).most_common()),
            "model_versions": dict(Counter(row["model_version"] or "unknown" for row in leaf_rows)),
        },
        "soil": {
            "tests": len(soil_rows),
            "atypical": sum(1 for row in soil_rows if row.get("typicality_flag") == "atypical"),
            "by_crop": dict(Counter(str(row.get("crop") or "unknown") for row in soil_rows).most_common()),
            "model_versions": dict(Counter(str(row.get("model_version") or "unknown") for row in soil_rows)),
        },
    }


def export_training_data(
    since,
    until,
    folder: Path,
    *,
    leaf: bool = True,
    soil: bool = True,
    images: bool = True,
    limit: int | None = None,
) -> ExportResult:
    folder.mkdir(parents=True, exist_ok=True)
    result = ExportResult(folder=folder)
    leaf_rows = export_leaf(since, until, folder, images=images, limit=limit, result=result) if leaf else []
    soil_rows = export_soil(since, until, folder, limit=limit, result=result) if soil else []
    result.summary = summarise(leaf_rows, soil_rows, since, until)
    (folder / "summary.json").write_text(json.dumps(result.summary, indent=2, ensure_ascii=False), encoding="utf-8")
    (folder / "README.txt").write_text(
        README.format(since=since.isoformat(), until=until.isoformat()), encoding="utf-8"
    )
    return result
