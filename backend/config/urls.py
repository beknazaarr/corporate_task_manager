from django.contrib import admin
from django.urls import include, path
from django.views.generic import TemplateView

urlpatterns = [
    path("", TemplateView.as_view(template_name="index.html")),
    path("admin/", admin.site.urls),
    path("api/reports/", include("task.report_urls")),
    path("api/users/", include("user.urls")),
    path("api/departments/", include("department.urls")),
    path("api/projects/", include("project.urls")),
    path("api/tasks/", include("task.urls")),
    path("api/comments/", include("comment.urls")),
    path("api/notifications/", include("notification.urls")),
    path("api/attachments/", include("attachment.urls")),
]
