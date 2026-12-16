from django.http import FileResponse
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied

from task.access import visible_tasks

from .models import Attachment
from .serializers import AttachmentSerializer


class AttachmentViewSet(mixins.CreateModelMixin, mixins.ListModelMixin,
                        mixins.RetrieveModelMixin, mixins.DestroyModelMixin,
                        viewsets.GenericViewSet):
    serializer_class = AttachmentSerializer

    def get_queryset(self):
        return Attachment.objects.filter(task__in=visible_tasks(self.request.user))

    def perform_create(self, serializer):
        serializer.save(uploaded_by=self.request.user)

    @action(detail=True)
    def download(self, request, pk=None):
        return FileResponse(self.get_object().file.open("rb"), as_attachment=True)

    def perform_destroy(self, instance):
        user = self.request.user
        if user.role != "admin" and user.id not in (instance.uploaded_by_id, instance.task.project.manager_id):
            raise PermissionDenied("Нельзя удалить чужой файл.")
        instance.file.delete(save=False)
        instance.delete()
