from django.urls import path

from .views import SpeechView

urlpatterns = [
    path("speech/", SpeechView.as_view(), name="speech"),
]
