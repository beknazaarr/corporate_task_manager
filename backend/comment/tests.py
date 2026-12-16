import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from project.models import Project
from task.models import Task
from user.models import User


class CommunicationTests(APITestCase):
    def setUp(self):
        self.boss = User.objects.create_user("boss", role="manager")
        self.worker = User.objects.create_user("worker")
        project = Project.objects.create(name="CRM", manager=self.boss)
        self.task = Task.objects.create(
            project=project, title="Отчёт", author=self.boss, assignee=self.worker,
            deadline=timezone.now() + timezone.timedelta(hours=3))
        self.client.force_authenticate(self.worker)

    def test_comment_notifies_manager(self):
        self.client.post("/api/comments/", {"task": self.task.id, "text": "Готово"})
        self.assertTrue(self.boss.notifications.filter(type="comment").exists())

    def test_outsider_cannot_comment(self):
        self.client.force_authenticate(User.objects.create_user("other"))
        response = self.client.post("/api/comments/", {"task": self.task.id, "text": "x"})
        self.assertEqual(response.status_code, 400)

    def test_upload_and_download(self):
        with tempfile.TemporaryDirectory() as folder, override_settings(MEDIA_ROOT=folder):
            file = SimpleUploadedFile("a.txt", b"data")
            response = self.client.post("/api/attachments/", {"task": self.task.id, "file": file})
            download = self.client.get(f"/api/attachments/{response.data['id']}/download/")
            self.assertEqual(b"".join(download.streaming_content), b"data")

    def test_reminder_created_once(self):
        call_command("send_reminders", verbosity=0)
        call_command("send_reminders", verbosity=0)
        self.assertEqual(self.worker.notifications.filter(type="deadline").count(), 1)
