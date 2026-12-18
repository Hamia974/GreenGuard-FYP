from django.apps import AppConfig
from django.db.models.signals import post_delete


class PredictionsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "predictions"

    def ready(self):
        from users.stored_files import delete_files_of

        # Remove the leaf photo from storage when its test is deleted,
        # including when the farm or the whole account is deleted.
        post_delete.connect(
            delete_files_of("uploaded_image"),
            sender="predictions.Prediction",
            weak=False,
            dispatch_uid="greenguard_delete_prediction_image",
        )
