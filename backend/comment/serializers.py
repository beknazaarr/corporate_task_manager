from rest_framework import serializers

from task.access import visible_tasks

from .models import Comment


class CommentSerializer(serializers.ModelSerializer):
    author_name = serializers.StringRelatedField(source="author")

    class Meta:
        model = Comment
        fields = ("id", "task", "author", "text", "created_at", "author_name")
        read_only_fields = ("author",)

    def validate_task(self, task):
        if not visible_tasks(self.context["request"].user).filter(pk=task.pk).exists():
            raise serializers.ValidationError("Нет доступа к задаче.")
        if self.instance and self.instance.task_id != task.pk:
            raise serializers.ValidationError("Комментарий нельзя перенести.")
        return task
