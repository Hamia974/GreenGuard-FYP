from django.apps import AppConfig


class HealthBuddyConfig(AppConfig):
    """The Health buddy agent: reasons over a farm's weather, soil and leaf tests and alerts the farmer."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "health_buddy"
