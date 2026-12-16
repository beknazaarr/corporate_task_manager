from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/users/", include("user.urls")),
    path("api/departments/", include("department.urls")),
    path("api/projects/", include("project.urls")),
    path("api/tasks/", include("task.urls")),
    path("api/comments/", include("comment.urls")),
    path("api/notifications/", include("notification.urls")),
    path("api/attachments/", include("attachment.urls")),
]

urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
