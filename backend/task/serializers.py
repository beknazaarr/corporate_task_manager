from rest_framework import serializers

from .models import Task


class TaskSerializer(serializers.ModelSerializer):
    is_overdue = serializers.BooleanField(read_only=True)
    project_manager = serializers.IntegerField(source="project.manager_id", read_only=True)
    project_name = serializers.StringRelatedField(source="project")
    assignee_name = serializers.StringRelatedField(source="assignee")

    class Meta:
        model = Task
        fields = ("id", "project", "title", "description", "author", "assignee", "status",
                  "priority", "deadline", "completed_at", "is_overdue", "created_at", "project_name", "assignee_name", "project_manager")
        read_only_fields = ("author",)

    def validate(self, attrs):
        if "project" not in attrs and "assignee" not in attrs:
            return attrs
        user = self.context["request"].user
        project = attrs.get("project") or self.instance.project
        assignee = attrs["assignee"] if "assignee" in attrs else getattr(self.instance, "assignee", None)
        if user.role != "admin" and project.manager_id != user.id:
            raise serializers.ValidationError({"project": "Вы не руководитель этого проекта."})
        if assignee and assignee.id != project.manager_id and not (
                assignee.is_active and project.members.filter(pk=assignee.pk).exists()):
            raise serializers.ValidationError({"assignee": "Исполнитель не участвует в проекте."})
        return attrs
