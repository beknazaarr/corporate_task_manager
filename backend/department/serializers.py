from rest_framework import serializers

from .models import Department


class DepartmentSerializer(serializers.ModelSerializer):
    employees_count = serializers.IntegerField(source="employees.count", read_only=True)

    class Meta:
        model = Department
        fields = ("id", "name", "description", "head", "employees_count")
