from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from department.models import Department
from project.models import Project
from task.models import Task
from user.models import User

PASSWORD = "Demo-pass-123"


class Command(BaseCommand):
    help = "Демо-данные (только при DEBUG)"

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Демо-данные доступны только при DEBUG=1")
        it, _ = Department.objects.get_or_create(name="IT-отдел")
        users = {}
        for role in ("admin", "manager", "employee"):
            user, created = User.objects.get_or_create(
                username=f"demo_{role}", defaults={"role": role, "department": it})
            if created:
                user.set_password(PASSWORD)
                user.save()
            users[role] = user
        project, _ = Project.objects.get_or_create(
            name="Демо-проект", manager=users["manager"], defaults={"status": "active"})
        project.members.add(users["employee"])
        for title, status, days in (("Составить ТЗ", "done", 1),
                                    ("Сверстать главную", "in_progress", 3),
                                    ("Написать отчёт", "new", -1)):
            Task.objects.get_or_create(project=project, title=title, defaults={
                "author": users["manager"], "assignee": users["employee"],
                "status": status, "deadline": timezone.now() + timedelta(days=days)})
        self.stdout.write(f"Готово. demo_admin, demo_manager, demo_employee. Пароль: {PASSWORD}")
