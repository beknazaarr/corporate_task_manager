from django.conf import settings
from django.db import models


class Notification(models.Model):
    class Type(models.TextChoices):
        ASSIGNMENT = "assignment", "Новое назначение"
        DEADLINE = "deadline", "Приближается срок"
        COMMENT = "comment", "Новый комментарий"

    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="Получатель", on_delete=models.CASCADE, related_name="notifications")
    task = models.ForeignKey("task.Task", verbose_name="Задача", on_delete=models.CASCADE, null=True, blank=True, related_name="notifications")
    type = models.CharField("Тип", max_length=10, choices=Type.choices)
    message = models.CharField("Сообщение", max_length=255)
    is_read = models.BooleanField("Прочитано", default=False)
    created_at = models.DateTimeField("Создано", auto_now_add=True)

    class Meta:
        verbose_name = "Уведомление"
        verbose_name_plural = "Уведомления"
        ordering = ["-created_at"]

    def __str__(self):
        return self.message
