from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from comment.models import Comment
from task.models import Task

from .models import Notification


@receiver(pre_save, sender=Task)
def remember_assignee(sender, instance, **kwargs):
    instance._old_assignee = Task.objects.filter(pk=instance.pk).values_list("assignee", flat=True).first()


@receiver(post_save, sender=Task)
def notify_assignment(sender, instance, **kwargs):
    if instance.assignee_id and instance.assignee_id != instance._old_assignee:
        Notification.objects.create(
            recipient_id=instance.assignee_id, task=instance, type="assignment",
            message=f"Вам назначена задача: {instance.title}"[:255])


@receiver(post_save, sender=Comment)
def notify_comment(sender, instance, created, **kwargs):
    if not created:
        return
    task = instance.task
    for user_id in {task.assignee_id, task.project.manager_id} - {None, instance.author_id}:
        Notification.objects.create(
            recipient_id=user_id, task=task, type="comment",
            message=f"Новый комментарий к задаче: {task.title}"[:255])
