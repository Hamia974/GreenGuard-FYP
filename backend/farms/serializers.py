from django.conf import settings
from rest_framework import serializers

from .models import Farm


class FarmSerializer(serializers.ModelSerializer):
    """Shapes farm objects in API responses per REST_API_SPEC.md section 2."""

    farm_id = serializers.UUIDField(source="id", read_only=True)

    class Meta:
        model = Farm
        fields = [
            "farm_id",
            "farm_name",
            "address",
            "latitude",
            "longitude",
            "created_at",
            "updated_at",
        ]


class FarmWriteSerializer(serializers.ModelSerializer):
    """Validates POST/PUT /api/v1/farms/ per REST_API_SPEC.md section 2."""

    class Meta:
        model = Farm
        fields = ["farm_name", "address", "latitude", "longitude"]

    # Pakistan's bounding box, matching isInPakistan() in the frontend's
    # features/geo/geo.ts. Applied while GEOCODING_COUNTRY_CODE is "PK".
    PAKISTAN_LATITUDE = (23.5, 37.1)
    PAKISTAN_LONGITUDE = (60.8, 77.9)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        latitude, longitude = attrs.get("latitude"), attrs.get("longitude")
        if (
            settings.GEOCODING_COUNTRY_CODE == "PK"
            and latitude is not None
            and longitude is not None
            and not (
                self.PAKISTAN_LATITUDE[0] <= float(latitude) <= self.PAKISTAN_LATITUDE[1]
                and self.PAKISTAN_LONGITUDE[0] <= float(longitude) <= self.PAKISTAN_LONGITUDE[1]
            )
        ):
            raise serializers.ValidationError(
                {"location": ["This location is outside Pakistan. Check the farm's address."]}
            )
        return attrs

    def validate_latitude(self, value):
        if value < -90 or value > 90:
            raise serializers.ValidationError("Latitude must be between -90 and 90.")
        return value

    def validate_longitude(self, value):
        if value < -180 or value > 180:
            raise serializers.ValidationError("Longitude must be between -180 and 180.")
        return value


class FarmGeocodeSerializer(serializers.Serializer):
    """Validates POST /api/v1/farms/geocode/ per REST_API_SPEC.md section 2."""

    address = serializers.CharField(max_length=500, trim_whitespace=True)
    language = serializers.ChoiceField(choices=["en", "ur"], required=False, default="en")
