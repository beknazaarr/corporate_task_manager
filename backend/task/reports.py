from django.db.models import Count, F, Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from project.models import Project
from user.permissions import IsManagerOrAdmin

from .access import visible_tasks
from .serializers import TaskSerializer

DONE = Q(status="done")


def not_finished_in_time():
    return ~DONE & Q(deadline__lt=timezone.now())


@api_view(["GET"])
def summary(request):
    """Выполненные, невыполненные и просроченные задачи."""
    return Response(visible_tasks(request.user).aggregate(
        total=Count("id"),
        done=Count("id", filter=DONE),
        not_done=Count("id", filter=~DONE),
        overdue=Count("id", filter=not_finished_in_time()),
    ))


@api_view(["GET"])
def overdue(request):
    tasks = visible_tasks(request.user).filter(not_finished_in_time()).order_by("deadline")
    return Response(TaskSerializer(tasks, many=True).data)


@api_view(["GET"])
@permission_classes([IsManagerOrAdmin])
def employees(request):
    """Эффективность: late включает и сданные с опозданием."""
    late = not_finished_in_time() | (DONE & Q(completed_at__gt=F("deadline")))
    rows = (visible_tasks(request.user).filter(assignee__isnull=False)
            .values("assignee", "assignee__username")
            .annotate(total=Count("id"), done=Count("id", filter=DONE),
                      late=Count("id", filter=late))
            .order_by("assignee__username"))
    return Response([{**row, "done_percent": round(row["done"] * 100 / row["total"])} for row in rows])


@api_view(["GET"])
@permission_classes([IsManagerOrAdmin])
def projects(request):
    items = Project.objects.all()
    if request.user.role != "admin":
        items = items.filter(manager=request.user)
    return Response([{
        "id": p.id, "name": p.name, "status": p.status, "progress": p.progress,
        "total": p.tasks.count(),
        "overdue": p.tasks.filter(not_finished_in_time()).count(),
    } for p in items])
