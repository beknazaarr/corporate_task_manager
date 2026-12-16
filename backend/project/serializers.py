from rest_framework import serializers

from user.models import User

from .models import Project


class ProjectSerializer(serializers.ModelSerializer):
    progress = serializers.IntegerField(read_only=True)
    manager = serializers.PrimaryKeyRelatedField(
        required=False,
        queryset=User.objects.filter(is_active=True, role__in=["manager", "admin"]))

    class Meta:
        model = Project
        fields = ("id", "name", "description", "manager", "members",
                  "status", "deadline", "progress")
