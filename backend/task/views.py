from django.db.models import Q
from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied, ValidationError

from user.permissions import IsManagerOrAdmin

from .models import Task
from .serializers import TaskSerializer


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer

    def get_queryset(self):
        user = self.request.user
        tasks = Task.objects.all()
        if user.role == "manager":
            tasks = tasks.filter(Q(project__manager=user) | Q(assignee=user))
        elif user.role != "admin":
            tasks = tasks.filter(assignee=user)
        # фильтры: ?status=new&priority=3&project=1
        for name in ("status", "priority", "project"):
            value = self.request.query_params.get(name)
            if value:
                if name != "status" and not value.isdecimal():
                    raise ValidationError({name: "Ожидается число."})
                tasks = tasks.filter(**{name: value})
        return tasks

    def get_permissions(self):
        if self.action == "create":
            return [IsManagerOrAdmin()]
        return super().get_permissions()

    def _can_manage(self, task):
        user = self.request.user
        return user.role == "admin" or (user.role == "manager" and task.project.manager_id == user.id)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def update(self, request, *args, **kwargs):
        if not self._can_manage(self.get_object()) and set(request.data) - {"status"}:
            raise PermissionDenied("Вы можете изменить только статус задачи.")
        return super().update(request, *args, **kwargs)

    def perform_destroy(self, instance):
        if not self._can_manage(instance):
            raise PermissionDenied("Удалить задачу может руководитель проекта.")
        instance.delete()
