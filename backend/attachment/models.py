from django.conf import settings
from django.db import models


class Attachment(models.Model):
    task = models.ForeignKey("task.Task", verbose_name="Задача", on_delete=models.CASCADE, related_name="attachments")
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="Загрузил", on_delete=models.CASCADE, related_name="attachments")
    file = models.FileField("Файл", upload_to="attachments/%Y/%m/")
    created_at = models.DateTimeField("Создано", auto_now_add=True)

    class Meta:
        verbose_name = "Вложение"
        verbose_name_plural = "Вложения"
        ordering = ["-created_at"]

    def __str__(self):
        return self.file.name
