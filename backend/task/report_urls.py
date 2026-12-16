from django.urls import path

from . import reports

urlpatterns = [
    path("summary/", reports.summary),
    path("overdue/", reports.overdue),
    path("employees/", reports.employees),
    path("projects/", reports.projects),
]
