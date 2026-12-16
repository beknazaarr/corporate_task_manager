from django.conf import settings
from django.db import models


class Project(models.Model):
    class Status(models.TextChoices):
        PLANNED = "planned", "Запланирован"
        ACTIVE = "active", "В работе"
        COMPLETED = "completed", "Завершён"

    name = models.CharField("Название", max_length=200)
    description = models.TextField("Описание", blank=True)
    manager = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="Руководитель", on_delete=models.PROTECT, related_name="managed_projects")
    members = models.ManyToManyField(settings.AUTH_USER_MODEL, verbose_name="Участники", blank=True, related_name="projects")
    status = models.CharField("Статус", max_length=10, choices=Status.choices, default=Status.PLANNED)
    deadline = models.DateField("Срок", null=True, blank=True)
    created_at = models.DateTimeField("Создано", auto_now_add=True)

    class Meta:
        verbose_name = "Проект"
        verbose_name_plural = "Проекты"
        ordering = ["-created_at"]

    @property
    def progress(self):
        """Процент выполненных задач проекта."""
        total = self.tasks.count()
        if not total:
            return 0
        return round(self.tasks.filter(status="done").count() * 100 / total)

    def __str__(self):
        return self.name
