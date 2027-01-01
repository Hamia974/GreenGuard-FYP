import csv
import io
import json
import shutil
import tempfile
from datetime import timedelta
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from PIL import Image

from adminpanel.training_export import flatten_request, leaf_row, review_order, soil_result_columns
from farms.models import Farm
from module2.models import Module2Analysis
from predictions.models import Prediction


def _module1(status="ok", top=0.9, crop="wheat"):
    return {
        "status": status,
        "prediction": None,
        "top3": [
            {"class_id": f"{crop}_yellow_rust", "confidence": top},
            {"class_id": f"{crop}_brown_rust", "confidence": 0.05},
            {"class_id": f"{crop}_septoria", "confidence": 0.01},
        ],
        "crop_source": "user",
        "detected_crop": crop,
        "warnings": ["BLURRY_IMAGE"] if status == "uncertain" else [],
        "model_version": "efficientnet_b0-1.0",
    }


SOIL_RESPONSE = {
    "crop_supported": True,
    "module2a": {
        **{f"{n}_risk": {"level": "low", "confidence": 0.6} for n in ("nitrogen", "phosphorus", "potassium", "magnesium", "zinc", "boron")},
        "nitrogen_risk": {"level": "high", "confidence": 0.95},
        "overall_nutrient_health": "moderate",
        "input_typicality": {"anomaly_score": 0.065, "flag": "typical"},
        "model_version": "module2a-v5",
    },
}


class RowTests(SimpleTestCase):
    def test_leaf_row_takes_the_top_three_and_leaves_the_label_empty(self):
        row = leaf_row("p1", timezone.now(), "f1", _module1(top=0.8812))
        self.assertEqual(row["top1_class"], "wheat_yellow_rust")
        self.assertEqual(row["top1_confidence"], 0.8812)
        self.assertEqual(row["top3_class"], "wheat_septoria")
        self.assertEqual(row["confirmed_class"], "")

    def test_leaf_row_copes_with_fewer_than_three(self):
        module1 = _module1()
        module1["top3"] = module1["top3"][:1]
        row = leaf_row("p1", timezone.now(), "f1", module1)
        self.assertEqual(row["top2_class"], "")
        self.assertEqual(row["top3_confidence"], "")

    def test_unsure_then_least_confident_first(self):
        now = timezone.now()
        rows = [
            leaf_row("sure", now, "f", _module1(top=0.95)),
            leaf_row("low", now, "f", _module1(top=0.40)),
            leaf_row("unsure", now, "f", _module1(status="uncertain", top=0.60)),
        ]
        self.assertEqual([r["prediction_id"] for r in sorted(rows, key=review_order)], ["unsure", "low", "sure"])

    def test_symptoms_become_true_false_columns(self):
        flat = flatten_request({"crop": "wheat", "ph_value": 4.5, "symptoms": {"stunted_growth": True, "weak_stems": False}})
        self.assertEqual(flat["crop"], "wheat")
        self.assertIs(flat["symptom_stunted_growth"], True)
        self.assertIs(flat["symptom_weak_stems"], False)
        self.assertNotIn("symptoms", flat)

    def test_soil_result_columns(self):
        row = soil_result_columns(SOIL_RESPONSE)
        self.assertEqual(row["nitrogen_level"], "high")
        self.assertEqual(row["nitrogen_confidence"], 0.95)
        self.assertEqual(row["typicality_flag"], "typical")
        self.assertEqual(row["model_version"], "module2a-v5")

    def test_unsupported_crop_gives_empty_results(self):
        row = soil_result_columns({"crop_supported": False, "module2a": None})
        self.assertEqual(row["nitrogen_level"], "")
        self.assertEqual(row["model_version"], "")


class ExportCommandTests(TestCase):
    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.out = Path(tempfile.mkdtemp()) / "export"
        self.addCleanup(shutil.rmtree, self.media, ignore_errors=True)
        self.addCleanup(shutil.rmtree, self.out.parent, ignore_errors=True)
        storage = override_settings(
            MEDIA_ROOT=self.media,
            STORAGES={
                "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
                "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
            },
        )
        storage.enable()
        self.addCleanup(storage.disable)
        user = get_user_model().objects.create_user(email="farmer@example.com", password="StrongPassword123", first_name="T", last_name="F")
        self.farm = Farm.objects.create(user=user, farm_name="Farm", address="Lahore", latitude=31.5, longitude=74.3)
        self.user = user

    def _photo(self):
        buffer = io.BytesIO()
        Image.new("RGB", (32, 32), (34, 139, 34)).save(buffer, format="JPEG")
        return SimpleUploadedFile("leaf.jpg", buffer.getvalue(), content_type="image/jpeg")

    def _prediction(self, module1, **extra):
        return Prediction.objects.create(
            user=self.user, farm=self.farm, uploaded_image=self._photo(),
            prediction_report={"module1": module1, "module2": None, "module3": {}}, **extra,
        )

    def _read(self, path):
        with open(path, encoding="utf-8-sig", newline="") as handle:
            return list(csv.DictReader(handle))

    def test_exports_leaf_photos_soil_answers_and_a_summary(self):
        sure = self._prediction(_module1(top=0.93))
        unsure = self._prediction(_module1(status="uncertain", top=0.31))
        self._prediction(_module1(), prediction_status=Prediction.Status.FAILED)
        Prediction.objects.create(user=self.user, farm=self.farm, uploaded_image=self._photo(), prediction_report={"disease": {}})
        Module2Analysis.objects.create(
            farm=self.farm, crop_supported=True,
            request_payload={"crop": "wheat", "ph_value": 4.5, "symptoms": {"stunted_growth": True}},
            response_payload=SOIL_RESPONSE,
        )

        call_command("export_training_data", "--out", str(self.out), stdout=io.StringIO())

        leaf = self._read(self.out / "leaf" / "leaf_tests.csv")
        self.assertEqual([row["prediction_id"] for row in leaf], [str(unsure.id), str(sure.id)])
        self.assertEqual(leaf[0]["status"], "uncertain")
        self.assertEqual(leaf[0]["image_file"], f"images/{unsure.id}.jpg")
        self.assertTrue((self.out / "leaf" / leaf[0]["image_file"]).is_file())
        self.assertEqual(leaf[0]["confirmed_class"], "")
        self.assertNotIn("farmer@example.com", (self.out / "leaf" / "leaf_tests.csv").read_text(encoding="utf-8-sig"))

        soil = self._read(self.out / "soil" / "soil_tests.csv")
        self.assertEqual(len(soil), 1)
        self.assertEqual(soil[0]["crop"], "wheat")
        self.assertEqual(soil[0]["symptom_stunted_growth"], "True")
        self.assertEqual(soil[0]["nitrogen_level"], "high")
        self.assertEqual(soil[0]["lab_nitrogen"], "")

        summary = json.loads((self.out / "summary.json").read_text(encoding="utf-8"))
        self.assertEqual(summary["leaf"]["tests"], 2)
        self.assertEqual(summary["leaf"]["uncertain"], 1)
        self.assertEqual(summary["leaf"]["uncertain_share"], 0.5)
        self.assertTrue((self.out / "README.txt").is_file())

    def test_date_range_only_leaf_and_no_images(self):
        old = self._prediction(_module1())
        Prediction.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=60))
        self._prediction(_module1())

        call_command("export_training_data", "--out", str(self.out), "--only", "leaf", "--no-images", stdout=io.StringIO())

        leaf = self._read(self.out / "leaf" / "leaf_tests.csv")
        self.assertEqual(len(leaf), 1)
        self.assertEqual(leaf[0]["image_file"], "")
        self.assertFalse((self.out / "leaf" / "images").exists())
        self.assertFalse((self.out / "soil").exists())

    def test_a_missing_photo_is_reported_not_fatal(self):
        prediction = self._prediction(_module1())
        Path(prediction.uploaded_image.path).unlink()
        output = io.StringIO()

        call_command("export_training_data", "--out", str(self.out), "--only", "leaf", stdout=output)

        self.assertIn("could not be read: 1", output.getvalue())
        self.assertEqual(self._read(self.out / "leaf" / "leaf_tests.csv")[0]["image_file"], "")

    def test_refuses_bad_dates_and_a_full_folder(self):
        with self.assertRaises(CommandError):
            call_command("export_training_data", "--since", "01-12-2026", stdout=io.StringIO())
        with self.assertRaises(CommandError):
            call_command("export_training_data", "--since", "2026-12-10", "--until", "2026-12-01", stdout=io.StringIO())
        self.out.mkdir(parents=True)
        (self.out / "x.txt").write_text("x")
        with self.assertRaises(CommandError):
            call_command("export_training_data", "--out", str(self.out), stdout=io.StringIO())
