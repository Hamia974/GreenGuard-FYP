"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from .views import health_check, wake

urlpatterns = [
    path('health/', health_check, name='health-check'),
    path('admin/', admin.site.urls),
    path('api/v1/wake/', wake, name='wake'),
    path('api/v1/auth/', include('authentication.urls')),
    path('api/v1/', include('users.urls')),
    path('api/v1/', include('farms.urls')),
    path('api/v1/', include('dashboard.urls')),
    path('api/v1/', include('weather.urls')),
    path('api/v1/', include('module1.urls')),
    path('api/v1/', include('module2.urls')),
    path('api/v1/', include('predictions.urls')),
    path('api/v1/', include('history.urls')),
    path('api/v1/', include('notifications.urls')),
    path('api/v1/', include('adminpanel.urls')),
    path('api/v1/', include('health_buddy.urls')),
    path('api/v1/', include('ai_services.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
