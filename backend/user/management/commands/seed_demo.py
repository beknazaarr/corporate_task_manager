from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from comment.models import Comment
from department.models import Department
from notification.models import Notification
from project.models import Project
from task.models import Task
from user.models import User

PASSWORD = "Demo-pass-123"

DEPARTMENTS = {
    "dev": ("Отдел разработки", "Веб- и мобильные приложения", "nurlan"),
    "design": ("Отдел дизайна", "Интерфейсы и фирменный стиль", "elena"),
    "market": ("Отдел маркетинга", "Продвижение и работа с клиентами", "alina"),
    "admin": ("Администрация", "Управление и инфраструктура", "azamat"),
}

# ключ: логин, имя, фамилия, роль, отдел, должность
USERS = {
    "azamat": ("a.osmonov", "Азамат", "Осмонов", "admin", "admin", "Системный администратор"),
    "nurlan": ("n.abdyldaev", "Нурлан", "Абдылдаев", "manager", "dev", "Руководитель разработки"),
    "aigul": ("a.sadykova", "Айгуль", "Садыкова", "manager", "market", "Менеджер проектов"),
    "bakyt": ("b.asanov", "Бакыт", "Асанов", "employee", "dev", "Backend-разработчик"),
    "daniyar": ("d.toktogulov", "Данияр", "Токтогулов", "employee", "dev", "Тестировщик"),
    "timur": ("t.ibraimov", "Тимур", "Ибраимов", "employee", "dev", "Frontend-разработчик"),
    "elena": ("e.kim", "Елена", "Ким", "employee", "design", "UI/UX-дизайнер"),
    "alina": ("a.petrova", "Алина", "Петрова", "employee", "market", "Маркетолог"),
}

# название, описание, руководитель, статус, срок в днях, задачи:
# (название, исполнитель, статус, приоритет, срок в днях, комментарий)
PROJECTS = [
    ("Интернет-магазин «Ала-Тоо Маркет»", "Сайт с каталогом, корзиной и онлайн-оплатой для розничной сети.",
     "nurlan", "active", 40, [
        ("Согласовать техническое задание", "bakyt", "done", 3, -20, "Заказчик подписал финальную версию."),
        ("Спроектировать базу данных", "bakyt", "done", 3, -12, ""),
        ("Нарисовать макеты каталога", "elena", "done", 2, -8, "Макеты загружены, правки учтены."),
        ("Разработать корзину и оформление заказа", "bakyt", "in_progress", 3, 5, "Корзина готова, делаю доставку."),
        ("Сверстать карточку товара", "timur", "review", 2, 1, "Проверьте, пожалуйста, на телефоне."),
        ("Подключить онлайн-оплату", "bakyt", "new", 3, 14, ""),
        ("Составить тест-кейсы для заказа", "daniyar", "in_progress", 2, -2, "Жду тестовый доступ к оплате."),
     ]),
    ("Мобильное приложение доставки", "Приложение для заказа и отслеживания доставки.",
     "nurlan", "active", 75, [
        ("Описать сценарии пользователя", "elena", "done", 2, -5, ""),
        ("Сделать прототип экранов", "elena", "in_progress", 2, 4, ""),
        ("Разработать API заказов", "bakyt", "new", 3, 18, ""),
        ("Настроить экран отслеживания", "timur", "new", 1, 25, ""),
     ]),
    ("Осенняя рекламная кампания", "Продвижение услуг компании в социальных сетях.",
     "aigul", "completed", -10, [
        ("Составить медиаплан", "alina", "done", 3, -40, ""),
        ("Подготовить баннеры", "elena", "done", 2, -30, ""),
        ("Собрать отчёт по результатам", "alina", "done", 2, -11, "Заявок стало больше, отчёт приложу к планёрке."),
     ]),
    ("Обновление корпоративного сайта", "Новый дизайн и тексты сайта компании.",
     "aigul", "active", 20, [
        ("Переписать раздел «О компании»", "alina", "review", 2, 2, "Черновик готов."),
        ("Обновить фирменные цвета и шрифты", "elena", "done", 1, -3, ""),
        ("Ускорить загрузку главной страницы", "timur", "in_progress", 2, 7, ""),
        ("Проверить формы обратной связи", "daniyar", "new", 3, -1, ""),
     ]),
]


class Command(BaseCommand):
    help = "Демонстрационные данные для пустой базы (только при DEBUG)"

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Демо-данные доступны только при DEBUG=1")
        if User.objects.exists() or Project.objects.exists():
            raise CommandError("База не пустая. Сначала выполните: python manage.py flush")
        now = timezone.now()
        departments = {key: Department.objects.create(name=name, description=text)
                       for key, (name, text, _) in DEPARTMENTS.items()}
        users = {}
        for key, (username, first, last, role, department, position) in USERS.items():
            users[key] = User.objects.create_user(
                username, f"{username}@example.com", PASSWORD, first_name=first, last_name=last,
                role=role, department=departments[department], position=position)
        for key, (_, _, head) in DEPARTMENTS.items():
            departments[key].head = users[head]
            departments[key].save()

        for name, text, boss, status, days, tasks in PROJECTS:
            project = Project.objects.create(
                name=name, description=text, manager=users[boss], status=status,
                deadline=(now + timedelta(days=days)).date())
            for title, who, task_status, priority, offset, note in tasks:
                project.members.add(users[who])
                deadline = now + timedelta(days=offset)
                task = Task.objects.create(
                    project=project, title=title, author=users[boss], assignee=users[who],
                    status=task_status, priority=priority, deadline=deadline)
                # история в прошлом: даты создания и завершения
                dates = {"created_at": min(now, deadline) - timedelta(days=7)}
                if task_status == "done":
                    dates["completed_at"] = min(now, deadline) - timedelta(hours=5)
                Task.objects.filter(pk=task.pk).update(**dates)
                if note:
                    Comment.objects.create(task=task, author=users[who], text=note)

        Notification.objects.filter(task__status="done").update(is_read=True)
        logins = ", ".join(u.username for u in users.values())
        self.stdout.write(f"Готово. Логины: {logins}. Пароль: {PASSWORD}")
