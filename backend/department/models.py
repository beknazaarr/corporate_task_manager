from django.conf import settings
from django.db import models


class Department(models.Model):
    name = models.CharField("Название", max_length=150, unique=True)
    description = models.TextField("Описание", blank=True)
    head = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="Начальник отдела", on_delete=models.SET_NULL, null=True, blank=True, related_name="headed_departments")
    created_at = models.DateTimeField("Создано", auto_now_add=True)

    class Meta:
        verbose_name = "Отдел"
        verbose_name_plural = "Отделы"
        ordering = ["name"]

    def __str__(self):
        return self.name
