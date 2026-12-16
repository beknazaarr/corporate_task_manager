from rest_framework.test import APITestCase

from project.models import Project
from user.models import User


class TaskApiTests(APITestCase):
    def setUp(self):
        self.boss = User.objects.create_user("boss", role="manager")
        self.worker = User.objects.create_user("worker")
        self.project = Project.objects.create(name="CRM", manager=self.boss)
        self.project.members.add(self.worker)
        self.data = {"project": self.project.id, "title": "Отчёт", "assignee": self.worker.id}

    def create_task(self):
        self.client.force_authenticate(self.boss)
        return self.client.post("/api/tasks/", self.data)

    def test_employee_cannot_create(self):
        self.client.force_authenticate(self.worker)
        self.assertEqual(self.client.post("/api/tasks/", self.data).status_code, 403)

    def test_employee_changes_only_status(self):
        url = f"/api/tasks/{self.create_task().data['id']}/"
        self.client.force_authenticate(self.worker)
        self.assertEqual(self.client.patch(url, {"title": "x"}).status_code, 403)
        self.assertEqual(self.client.patch(url, {"status": "done"}).status_code, 200)
        self.assertEqual(self.client.delete(url).status_code, 403)
        self.assertEqual(self.client.get(f"/api/projects/{self.project.id}/").data["progress"], 100)

    def test_outsider_cannot_be_assignee(self):
        self.data["assignee"] = User.objects.create_user("other").id
        self.assertEqual(self.create_task().status_code, 400)
