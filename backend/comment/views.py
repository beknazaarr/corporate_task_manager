from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied, ValidationError

from task.access import visible_tasks

from .models import Comment
from .serializers import CommentSerializer


class CommentViewSet(viewsets.ModelViewSet):
    serializer_class = CommentSerializer

    def get_queryset(self):
        comments = Comment.objects.filter(task__in=visible_tasks(self.request.user))
        task = self.request.query_params.get("task")
        if task:
            if not task.isdecimal():
                raise ValidationError({"task": "Ожидается число."})
            comments = comments.filter(task=task)
        return comments

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def perform_update(self, serializer):
        if serializer.instance.author != self.request.user:
            raise PermissionDenied("Изменить комментарий может только автор.")
        serializer.save()

    def perform_destroy(self, instance):
        if instance.author != self.request.user and self.request.user.role != "admin":
            raise PermissionDenied("Нельзя удалить чужой комментарий.")
        instance.delete()
