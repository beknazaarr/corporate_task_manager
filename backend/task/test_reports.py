from django.utils import timezone
from rest_framework.test import APITestCase

from project.models import Project
from task.models import Task
from user.models import User


class ReportTests(APITestCase):
    def test_reports(self):
        boss = User.objects.create_user("boss", role="manager")
        worker = User.objects.create_user("worker")
        project = Project.objects.create(name="CRM", manager=boss)
        past = timezone.now() - timezone.timedelta(days=1)
        for status in ("new", "done"):
            Task.objects.create(project=project, title=status, author=boss,
                                assignee=worker, status=status, deadline=past)
        self.client.force_authenticate(boss)
        self.assertEqual(self.client.get("/api/reports/summary/").data["overdue"], 1)
        row = self.client.get("/api/reports/employees/").data[0]
        self.assertEqual((row["late"], row["done_percent"]), (2, 50))
        self.assertEqual(self.client.get("/api/reports/projects/").data[0]["progress"], 50)
        self.client.force_authenticate(worker)
        self.assertEqual(self.client.get("/api/reports/employees/").status_code, 403)
