# Корпоративная система управления задачами

Веб-приложение для распределения и контроля задач внутри компании.
Стек: Python, Django, Django REST Framework, SQLite.

## Запуск (Linux)

    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    cd backend
    python manage.py migrate
    python manage.py seed_demo
    python manage.py runserver

Тесты: `python manage.py test`. Напоминания о сроках: `python manage.py send_reminders`.

## Роли

- Администратор: полное управление.
- Руководитель: свои проекты, задачи, отчёты по ним.
- Сотрудник: свои задачи, статусы, комментарии, вложения.

## API

Заголовок: `Authorization: Token <токен>`.

| Адрес | Назначение |
|---|---|
| /api/users/ | регистрация, вход, профиль, сотрудники |
| /api/departments/ | отделы |
| /api/projects/ | проекты |
| /api/tasks/ | задачи |
| /api/comments/ | комментарии |
| /api/attachments/ | вложения |
| /api/notifications/ | уведомления |
| /api/reports/ | summary, overdue, employees, projects |
