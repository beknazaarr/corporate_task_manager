from django.db.models import Q

from .models import Task


def visible_tasks(user):
    """Задачи, доступные пользователю по его роли."""
    if user.role == "admin":
        return Task.objects.all()
    if user.role == "manager":
        return Task.objects.filter(Q(project__manager=user) | Q(assignee=user))
    return Task.objects.filter(assignee=user)
