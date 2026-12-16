from django.core.validators import FileExtensionValidator
from rest_framework import serializers

from task.access import visible_tasks

from .models import Attachment

ALLOWED = ["pdf", "doc", "docx", "xls", "xlsx", "txt", "png", "jpg", "jpeg", "zip"]


class AttachmentSerializer(serializers.ModelSerializer):
    file = serializers.FileField(write_only=True, validators=[FileExtensionValidator(ALLOWED)])
    filename = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = ("id", "task", "file", "filename", "uploaded_by", "created_at")
        read_only_fields = ("uploaded_by",)

    def get_filename(self, obj):
        return obj.file.name.rsplit("/", 1)[-1]

    def validate_file(self, file):
        if file.size > 10 * 1024 * 1024:
            raise serializers.ValidationError("Файл больше 10 МБ.")
        return file

    def validate_task(self, task):
        if not visible_tasks(self.context["request"].user).filter(pk=task.pk).exists():
            raise serializers.ValidationError("Нет доступа к задаче.")
        return task
