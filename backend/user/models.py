from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "admin", "Администратор"
        MANAGER = "manager", "Руководитель"
        EMPLOYEE = "employee", "Сотрудник"

    role = models.CharField("Роль", max_length=10, choices=Role.choices, default=Role.EMPLOYEE)
    department = models.ForeignKey("department.Department", verbose_name="Отдел",
        on_delete=models.SET_NULL, null=True, blank=True, related_name="employees")
    position = models.CharField("Должность", max_length=100, blank=True)
    phone = models.CharField("Телефон", max_length=20, blank=True)

    class Meta:
        verbose_name = "Сотрудник"
        verbose_name_plural = "Сотрудники"
        ordering = ["username"]

    def save(self, *args, **kwargs):
        if self.is_superuser:
            self.role = self.Role.ADMIN
        super().save(*args, **kwargs)

    def __str__(self):
        return self.get_full_name() or self.username
