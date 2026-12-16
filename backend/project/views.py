from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import BasePermission, IsAuthenticated

from user.permissions import IsManagerOrAdmin

from .models import Project
from .serializers import ProjectSerializer


class IsProjectManagerOrAdmin(BasePermission):
    def has_object_permission(self, request, view, obj):
        return request.user.role == "admin" or obj.manager_id == request.user.id


class ProjectViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectSerializer

    def get_queryset(self):
        user = self.request.user
        projects = Project.objects.all()
        if user.role != "admin":
            projects = projects.filter(
                Q(manager=user) | Q(members=user) | Q(tasks__assignee=user)).distinct()
        return projects

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAuthenticated()]
        return [IsManagerOrAdmin(), IsProjectManagerOrAdmin()]

    def perform_create(self, serializer):
        user = self.request.user
        manager = serializer.validated_data.get("manager") if user.role == "admin" else None
        serializer.save(manager=manager or user)

    def perform_update(self, serializer):
        if self.request.user.role != "admin":
            serializer.validated_data.pop("manager", None)
        serializer.save()
