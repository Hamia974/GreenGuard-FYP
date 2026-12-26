from django.urls import path

from .views import Module2AnalyzeView, Module2VoiceFillView

urlpatterns = [
    path("module2/analyze/", Module2AnalyzeView.as_view(), name="module2-analyze"),
    path("module2/voice-fill/", Module2VoiceFillView.as_view(), name="module2-voice-fill"),
]
