from io import StringIO

from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings

from task.models import Task


@override_settings(DEBUG=True)
class SeedDemoTests(TestCase):
    def test_seed_only_empty_database(self):
        call_command("seed_demo", stdout=StringIO())
        self.assertEqual(Task.objects.count(), 18)
        with self.assertRaises(CommandError):
            call_command("seed_demo")
