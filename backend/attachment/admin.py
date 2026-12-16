from django.contrib import admin

from .models import Attachment


@admin.register(Attachment)
class AttachmentAdmin(admin.ModelAdmin):
    list_display = ("file", "task", "uploaded_by", "created_at")
    list_filter = ()
    search_fields = ("file",)
