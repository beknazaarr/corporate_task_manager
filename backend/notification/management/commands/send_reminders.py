from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from notification.models import Notification
from task.models import Task


class Command(BaseCommand):
    help = "Напоминания о задачах, срок которых наступает в течение суток"

    def handle(self, *args, **options):
        now = timezone.now()
        tasks = Task.objects.filter(
            deadline__range=(now, now + timedelta(days=1)), assignee__isnull=False
        ).exclude(status="done")
        count = 0
        for task in tasks:
            _, created = Notification.objects.get_or_create(
                recipient_id=task.assignee_id, task=task, type="deadline",
                defaults={"message": f"Приближается срок задачи: {task.title}"[:255]})
            count += created
        self.stdout.write(f"Создано напоминаний: {count}")
