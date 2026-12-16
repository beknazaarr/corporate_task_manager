from django.conf import settings
from django.db import models
from django.utils import timezone


class Task(models.Model):
    class Status(models.TextChoices):
        NEW = "new", "Новая"
        IN_PROGRESS = "in_progress", "В работе"
        REVIEW = "review", "На проверке"
        DONE = "done", "Выполнена"

    class Priority(models.IntegerChoices):
        LOW = 1, "Низкий"
        MEDIUM = 2, "Средний"
        HIGH = 3, "Высокий"

    project = models.ForeignKey("project.Project", verbose_name="Проект", on_delete=models.CASCADE, related_name="tasks")
    title = models.CharField("Название", max_length=200)
    description = models.TextField("Описание", blank=True)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="Автор", on_delete=models.PROTECT, related_name="created_tasks")
    assignee = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="Исполнитель", on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_tasks")
    status = models.CharField("Статус", max_length=12, choices=Status.choices, default=Status.NEW)
    priority = models.PositiveSmallIntegerField("Приоритет", choices=Priority.choices, default=Priority.MEDIUM)
    deadline = models.DateTimeField("Срок выполнения", null=True, blank=True)
    completed_at = models.DateTimeField("Выполнена", null=True, blank=True, editable=False)
    created_at = models.DateTimeField("Создано", auto_now_add=True)

    class Meta:
        verbose_name = "Задача"
        verbose_name_plural = "Задачи"
        ordering = ["-created_at"]

    @property
    def is_overdue(self):
        if not self.deadline:
            return False
        return (self.completed_at or timezone.now()) > self.deadline

    def save(self, *args, **kwargs):
        if self.status != self.Status.DONE:
            self.completed_at = None
        elif not self.completed_at:
            self.completed_at = timezone.now()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title
