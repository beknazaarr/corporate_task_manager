from django.core import mail
from rest_framework.test import APITestCase

from .models import User


class AuthTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("ivan", "ivan@test.kg", "Str0ng-pass-1")

    def test_register_cannot_choose_role(self):
        data = {"username": "petr", "email": "petr@test.kg", "password": "Str0ng-pass-1", "role": "admin"}
        self.assertEqual(self.client.post("/api/users/register/", data).status_code, 201)
        self.assertEqual(User.objects.get(username="petr").role, "employee")

    def test_login_and_logout(self):
        token = self.client.post("/api/users/login/", {"username": "ivan", "password": "Str0ng-pass-1"}).data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(self.client.get("/api/users/me/").data["username"], "ivan")
        self.assertEqual(self.client.post("/api/users/logout/").status_code, 204)
        self.assertEqual(self.client.get("/api/users/me/").status_code, 401)

    def test_user_list_permissions(self):
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get("/api/users/").status_code, 403)
        self.user.role = "manager"
        self.assertEqual(self.client.get("/api/users/").status_code, 200)

    def test_password_reset(self):
        self.client.post("/api/users/password-reset/", {"email": "ivan@test.kg"})
        data = dict(line.split(": ") for line in mail.outbox[0].body.splitlines())
        data["new_password"] = "An0ther-pass-2"
        self.assertEqual(self.client.post("/api/users/password-reset/confirm/", data).status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("An0ther-pass-2"))

    def test_admin_cannot_disable_self(self):
        self.user.role = "admin"
        self.user.save()
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.delete(f"/api/users/{self.user.id}/").status_code, 403)
