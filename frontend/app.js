const $ = s => document.querySelector(s);
const app = $("#app");
const STATUS = {new: "Новая", in_progress: "В работе", review: "На проверке", done: "Выполнена"};
const PRIORITY = {1: "Низкий", 2: "Средний", 3: "Высокий"};
let me = null;

const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const boss = () => me.role !== "employee";
const date = v => v ? new Date(v).toLocaleString("ru-RU", {dateStyle: "short", timeStyle: "short"}) : "без срока";
const options = (map, selected) => Object.entries(map)
  .map(([k, v]) => `<option value="${k}" ${String(selected) === k ? "selected" : ""}>${esc(v)}</option>`).join("");

async function request(url, method = "GET", body) {
  const headers = {};
  const token = localStorage.getItem("token");
  if (token) headers.Authorization = "Token " + token;
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const res = await fetch("/api/" + url, {method, headers, body, credentials: "omit"});
  if (res.status === 401) { localStorage.removeItem("token"); me = null; location.hash = "login"; }
  if (!res.ok) {
    const data = await res.json().catch(() => ({detail: "Ошибка сервера"}));
    throw new Error(Object.values(data).flat().join("\n"));
  }
  return res.status === 204 ? null : res.json();
}

function fail(error) {
  let box = $("#error");
  if (!box) app.insertAdjacentHTML("afterbegin", '<p id="error" class="error"></p>');
  $("#error").textContent = error.message;
  scrollTo(0, 0);
}

function onSubmit(selector, handler) {
  const form = $(selector);
  if (form) form.onsubmit = e => { e.preventDefault(); handler(new FormData(form), form).catch(fail); };
}

const field = (name, label, type = "text", value = "") =>
  `<input name="${name}" type="${type}" placeholder="${label}" value="${esc(value)}" required>`;

function authPage(page) {
  const views = {
    login: ["Вход", field("username", "Логин") + field("password", "Пароль", "password")],
    register: ["Регистрация", field("username", "Логин") + field("email", "Email", "email") + field("password", "Пароль", "password")],
    reset: ["Восстановление пароля", field("email", "Email", "email")],
    confirm: ["Новый пароль", field("uid", "uid из письма") + field("token", "token из письма") + field("new_password", "Новый пароль", "password")],
  };
  const [title, fields] = views[page];
  app.innerHTML = `<div class="card auth"><h2>${title}</h2><form id="auth">${fields}<button>Отправить</button></form>
    <a href="#login">Вход</a> · <a href="#register">Регистрация</a> · <a href="#reset">Забыли пароль?</a></div>`;
  onSubmit("#auth", async form => {
    const data = Object.fromEntries(form);
    const url = {login: "login/", register: "register/", reset: "password-reset/", confirm: "password-reset/confirm/"}[page];
    const result = await request("users/" + url, "POST", data);
    if (page === "login") { localStorage.setItem("token", result.token); location.hash = "home"; }
    else location.hash = page === "reset" ? "confirm" : "login";
  });
}

async function taskForm(task) {
  const [all, users] = await Promise.all([request("projects/"), request("users/")]);
  const projects = all.filter(p => me.role === "admin" || p.manager === me.id);
  if (!projects.length) return "";
  managed = projects;
  const names = Object.fromEntries(users.map(u => [u.id, u.username]));
  const local = task?.deadline ? new Date(new Date(task.deadline) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
  return `<details><summary>${task ? "Редактировать" : "Новая задача"}</summary><form id="task">
    <select name="project">${options(Object.fromEntries(projects.map(p => [p.id, p.name])), task?.project)}</select>
    ${field("title", "Название", "text", task?.title)}
    <textarea name="description" placeholder="Описание">${esc(task?.description)}</textarea>
    <select name="assignee"><option value="">Без исполнителя</option>${options(names, task?.assignee)}</select>
    <select name="priority">${options(PRIORITY, task?.priority ?? 2)}</select>
    <input name="deadline" type="datetime-local" value="${local}">
    <button>Сохранить</button></form></details>`;
}

let managed = [];

function bindTaskForm(url, method) {
  const select = $('#task [name="project"]');
  if (select) {
    const limit = () => {
      const project = managed.find(p => p.id == select.value);
      for (const option of $('#task [name="assignee"]').options) {
        option.hidden = option.disabled = !!option.value &&
          ![project.manager, ...project.members].includes(Number(option.value));
        if (option.disabled && option.selected) option.parentElement.value = "";
      }
    };
    select.onchange = limit;
    limit();
  }
  onSubmit("#task", async form => {
    const data = Object.fromEntries(form);
    data.assignee ||= null;
    data.deadline = data.deadline ? new Date(data.deadline).toISOString() : null;
    await request(url, method, data);
    route();
  });
}

const pages = {
  async tasks(id) {
    if (id) return taskPage(id);
    const tasks = await request("tasks/");
    const card = t => `<a data-project="${t.project}" data-assignee="${t.assignee ?? ""}" data-priority="${t.priority}" class="card task ${t.is_overdue && t.status !== "done" ? "late" : ""}" draggable="true" data-id="${t.id}" href="#tasks/${t.id}">
      <b>${esc(t.title)}</b><br><small>${esc(t.project_name)}<br>${esc(t.assignee_name || "Без исполнителя")}</small><br>
      <span class="tag p${t.priority}">${PRIORITY[t.priority]}</span><span class="tag date">${date(t.deadline)}</span></a>`;
    app.innerHTML = `<h2>Задачи</h2>${boss() ? await taskForm() : ""}<div class="filters">
      <input data-filter="search" type="search" placeholder="Поиск по названию">
      ${[["project", "Все проекты", Object.fromEntries(tasks.map(t => [t.project, t.project_name]))],
         ["assignee", "Все исполнители", Object.fromEntries(tasks.filter(t => t.assignee).map(t => [t.assignee, t.assignee_name]))],
         ["priority", "Любой приоритет", PRIORITY]]
        .map(([key, label, map]) => `<select data-filter="${key}"><option value="">${label}</option>${options(map)}</select>`).join("")}</div>
      <div class="board">
      ${Object.entries(STATUS).map(([key, name]) => {
        const list = tasks.filter(t => t.status === key);
        return `<section class="column" data-status="${key}" style="--c:var(--${key})"><h3>${name}<span>${list.length}</span></h3>
          ${list.map(card).join("") || "<small>Перетащите задачу сюда</small>"}</section>`;
      }).join("")}</div>`;
    app.querySelectorAll(".task").forEach(el => el.ondragstart = e => e.dataTransfer.setData("text/task", el.dataset.id));
    app.querySelectorAll(".column").forEach(col => {
      col.ondragover = e => { e.preventDefault(); col.classList.add("over"); };
      col.ondragleave = () => col.classList.remove("over");
      col.ondrop = e => {
        e.preventDefault();
        col.classList.remove("over");
        const id = e.dataTransfer.getData("text/task");
        if (id) request(`tasks/${id}/`, "PATCH", {status: col.dataset.status}).then(route).catch(fail);
      };
    });
    const apply = () => app.querySelectorAll(".column").forEach(col => {
      col.querySelectorAll(".task").forEach(el => el.hidden = Object.entries(filters).some(([key, value]) => value &&
        (key === "search" ? !el.querySelector("b").textContent.toLowerCase().includes(value.toLowerCase()) : el.dataset[key] !== value)));
      col.querySelector("h3 span").textContent = col.querySelectorAll(".task:not([hidden])").length;
    });
    app.querySelectorAll("[data-filter]").forEach(el => {
      el.value = filters[el.dataset.filter] || "";
      el.oninput = () => { filters[el.dataset.filter] = el.value; apply(); };
    });
    apply();
    bindTaskForm("tasks/", "POST");
  },

  async projects(id) {
    const [projects, users] = await Promise.all([request("projects/"), boss() ? request("users/") : []]);
    const project = projects.find(p => p.id == id);
    if (id && !project) throw new Error("Проект не найден");
    const canEdit = project && (me.role === "admin" || (boss() && project.manager === me.id));
    const states = {planned: "Запланирован", active: "В работе", completed: "Завершён"};
    const names = list => Object.fromEntries(list.map(u => [u.id, u.username]));
    const form = `<form id="project">${input("name", "Название проекта", project?.name, "text", true)}
      <textarea name="description" placeholder="Описание">${esc(project?.description)}</textarea>
      ${input("deadline", "Срок", project?.deadline, "date")}
      <label>Статус <select name="status">${options(states, project?.status)}</select></label>
      ${me.role === "admin" ? `<label>Руководитель <select name="manager">${options(names(users.filter(u => u.is_active && u.role !== "employee")), project?.manager ?? me.id)}</select></label>` : ""}
      <label>Участники (Ctrl для выбора нескольких)</label><select name="members" multiple>
      ${users.filter(u => u.is_active || project?.members.includes(u.id)).map(u => `<option value="${u.id}" ${project?.members.includes(u.id) ? "selected" : ""}>${esc(u.username)}</option>`).join("")}
      </select><button>Сохранить</button></form>`;
    const info = p => `<small>${states[p.status]}, срок: ${p.deadline ? new Date(p.deadline).toLocaleDateString("ru-RU") : "не задан"}</small>`;
    app.innerHTML = id
      ? `<h2>${esc(project.name)}</h2><div class="card">${esc(project.description)}<br>${info(project)}<br>
         <progress value="${project.progress}" max="100"></progress> ${project.progress}%</div>${canEdit ? form : ""}`
      : `<h2>Проекты</h2>${boss() ? `<details><summary>Новый проект</summary>${form}</details>` : ""}` +
        projects.map(p => `<a class="card" href="#projects/${p.id}"><b>${esc(p.name)}</b><br>${info(p)}<br>
          <progress value="${p.progress}" max="100"></progress> ${p.progress}%</a>`).join("");
    if (canEdit) deleteButton("Удалить проект", `projects/${id}/`, "projects");
    onSubmit("#project", async data => {
      const body = Object.fromEntries(data);
      body.members = data.getAll("members");
      body.deadline ||= null;
      await request(id ? `projects/${id}/` : "projects/", id ? "PATCH" : "POST", body);
      route();
    });
  },

  async notifications() {
    const items = await request("notifications/");
    app.innerHTML = `<h2>Уведомления</h2><button id="read">Прочитать все</button><p></p>` +
      items.map(n => `<a class="card" data-note="${n.id}" href="#tasks/${n.task}">${n.is_read ? esc(n.message) : `<b>${esc(n.message)}</b>`}
        <br><small>${date(n.created_at)}</small></a>`).join("");
    app.querySelectorAll("[data-note]").forEach(el => el.onclick = () => request(`notifications/${el.dataset.note}/read/`, "POST").catch(fail));
    $("#read").onclick = () => request("notifications/read-all/", "POST").then(route).catch(fail);
  },

  async reports() {
    const [s, rows, projects, tasks] = await Promise.all(
      ["reports/summary/", "reports/employees/", "reports/projects/", "tasks/"].map(url => request(url)));
    const stat = (name, value, color) => `<div class="card" style="--c:var(--${color})">${name}<b>${value}</b></div>`;
    const bar = (name, text, percent, color = "blue") => `<div>${esc(name)} <small>${text}</small></div>
      <div class="bar"><span style="width:${percent}%;--c:var(--${color})"></span></div>`;
    let from = 0;
    const counts = Object.keys(STATUS).map(k => [k, tasks.filter(t => t.status === k).length]);
    const slices = counts.map(([k, n]) => {
      const start = from;
      from += tasks.length ? n * 100 / tasks.length : 0;
      return `var(--${k}) ${start}% ${from}%`;
    }).join(",");
    app.innerHTML = `<h2>Отчёты</h2><div class="stats">${stat("Всего задач", s.total, "ink")}
      ${stat("Выполнено", s.done, "done")}${stat("Не выполнено", s.not_done, "in_progress")}${stat("Просрочено", s.overdue, "late")}</div>
      <div class="grid"><div class="card"><h3>Задачи по статусам</h3>
        <div class="donut" style="background:${tasks.length ? `conic-gradient(${slices})` : "var(--line)"}"></div>
        ${counts.map(([k, n]) => `<div class="legend" style="--c:var(--${k})"><i></i>${STATUS[k]}: ${n}</div>`).join("")}</div>
      <div class="card"><h3>Эффективность сотрудников</h3>${rows.map(r =>
        bar(r.assignee__username, `${r.done} из ${r.total}, с опозданием: ${r.late}`, r.done_percent, "done")).join("") || "Нет данных"}</div>
      <div class="card"><h3>Прогресс проектов</h3>${projects.map(p =>
        bar(p.name, `${p.progress}%, просрочено: ${p.overdue}`, p.progress)).join("") || "Нет проектов"}</div></div>`;
  },
};

async function taskPage(id) {
  const [t, comments, files] = await Promise.all(
    [request(`tasks/${id}/`), request("comments/?task=" + id), request("attachments/")]);
  const manage = me.role === "admin" || (boss() && t.project_manager === me.id);
  app.innerHTML = `<h2>${esc(t.title)}</h2><div class="card">${esc(t.description)}<br>
    <small>${esc(t.project_name)} · Исполнитель: ${esc(t.assignee_name || "не назначен")} · ${PRIORITY[t.priority]} · ${date(t.deadline)}</small></div>
    <p>Статус: <select id="status">${options(STATUS, t.status)}</select></p>${manage ? await taskForm(t) : ""}
    <h3>Файлы</h3>${files.filter(f => f.task === t.id).map(f => `<p><a href="#" data-file="${f.id}">${esc(f.filename)}</a> ${manage || f.uploaded_by === me.id ? `<button class="danger" data-remove="attachments/${f.id}/">Удалить</button>` : ""}</p>`).join("")}
    <form id="upload"><input type="file" name="file" required><button>Загрузить</button></form>
    <h3>Комментарии</h3>${comments.map(c => `<div class="card"><small>${esc(c.author_name)} · ${date(c.created_at)}</small><br><span>${esc(c.text)}</span><p>
      ${c.author === me.id ? `<button class="danger edit" data-edit="${c.id}">Изменить</button>` : ""}
      ${c.author === me.id || me.role === "admin" ? `<button class="danger" data-remove="comments/${c.id}/">Удалить</button>` : ""}</p></div>`).join("")}
    <form id="comment"><textarea name="text" required></textarea><button>Отправить</button></form>`;
  if (manage) deleteButton("Удалить задачу", `tasks/${id}/`, "tasks");
  $("#status").onchange = e => request(`tasks/${id}/`, "PATCH", {status: e.target.value}).then(route).catch(fail);
  bindTaskForm(`tasks/${id}/`, "PATCH");
  onSubmit("#upload", async data => { data.append("task", id); await request("attachments/", "POST", data); route(); });
  onSubmit("#comment", async data => { await request("comments/", "POST", {task: id, text: data.get("text")}); route(); });
  app.querySelectorAll("[data-remove]").forEach(button => button.onclick = () =>
    confirm("Удалить?") && request(button.dataset.remove, "DELETE").then(route).catch(fail));
  app.querySelectorAll("[data-edit]").forEach(button => button.onclick = () => {
    const comment = comments.find(c => c.id == button.dataset.edit);
    const card = button.closest(".card");
    card.innerHTML = `<form><textarea name="text" required>${esc(comment.text)}</textarea><button>Сохранить</button></form>`;
    card.querySelector("form").onsubmit = e => {
      e.preventDefault();
      request(`comments/${comment.id}/`, "PATCH", {text: new FormData(e.target).get("text")}).then(route).catch(fail);
    };
  });
  app.querySelectorAll("[data-file]").forEach(link => link.onclick = async e => {
    e.preventDefault();
    const res = await fetch(`/api/attachments/${link.dataset.file}/download/`,
      {headers: {Authorization: "Token " + localStorage.getItem("token")}, credentials: "omit"});
    if (!res.ok) return fail(new Error("Не удалось скачать файл"));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await res.blob());
    a.download = link.textContent;
    a.click();
  });
}

const filters = {};

function deleteButton(text, url, back) {
  app.insertAdjacentHTML("beforeend", `<p><button class="danger" id="del">${text}</button></p>`);
  $("#del").onclick = () => confirm(text + "? Отменить это нельзя.") &&
    request(url, "DELETE").then(() => location.hash = back).catch(fail);
}

const input = (name, label, value = "", type = "text", required = false) =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${required ? "required" : ""}></label>`;

Object.assign(pages, {
  async profile() {
    app.innerHTML = `<h2>Профиль</h2><div class="card"><b>${esc(me.username)}</b><br>
      Должность: ${esc(me.position || "не указана")}<br>Отдел: ${esc(me.department_name || "не указан")}</div>
      <form id="profile">${input("first_name", "Имя", me.first_name)}${input("last_name", "Фамилия", me.last_name)}
      ${input("email", "Email", me.email, "email")}${input("phone", "Телефон", me.phone, "tel")}<button>Сохранить</button></form>`;
    onSubmit("#profile", async data => { await request("users/me/", "PATCH", Object.fromEntries(data)); route(); });
  },

  async users(id) {
    if (me.role !== "admin") return;
    const [users, departments] = await Promise.all([request("users/"), request("departments/")]);
    const u = users.find(x => x.id == id);
    app.innerHTML = `<h2>Сотрудники</h2><form id="user">${input("username", "Логин", u?.username, "text", true)}
      ${input("password", u ? "Новый пароль (необязательно)" : "Пароль", "", "password", !u)}
      ${input("first_name", "Имя", u?.first_name)}${input("last_name", "Фамилия", u?.last_name)}
      ${input("email", "Email", u?.email, "email")}${input("phone", "Телефон", u?.phone)}${input("position", "Должность", u?.position)}
      <select name="role">${options({employee: "Сотрудник", manager: "Руководитель", admin: "Администратор"}, u?.role)}</select>
      <select name="department"><option value="">Без отдела</option>${options(Object.fromEntries(departments.map(d => [d.id, d.name])), u?.department)}</select>
      <select name="is_active">${options({true: "Активен", false: "Отключён"}, u?.is_active ?? true)}</select>
      <button>${u ? "Сохранить" : "Добавить сотрудника"}</button></form>
      ${users.map(x => `<a class="card" href="#users/${x.id}"><b>${esc(x.username)}</b> ${esc(x.first_name)} ${esc(x.last_name)}<br>
        <small>${esc(x.position)} ${x.is_active ? "" : "(отключён)"}</small></a>`).join("")}`;
    onSubmit("#user", async form => {
      const data = Object.fromEntries(form);
      if (!data.password) delete data.password;
      data.department ||= null;
      await request(u ? `users/${u.id}/` : "users/", u ? "PATCH" : "POST", data);
      location.hash = "users";
      if (!u) route();
    });
  },

  async departments(id) {
    if (me.role !== "admin") return;
    const [items, users] = await Promise.all([request("departments/"), request("users/")]);
    const d = items.find(x => x.id == id);
    app.innerHTML = `<h2>Отделы</h2><form id="department">${input("name", "Название", d?.name, "text", true)}
      ${input("description", "Описание", d?.description)}
      <select name="head"><option value="">Без начальника</option>${options(Object.fromEntries(users.filter(u => u.is_active).map(u => [u.id, u.username])), d?.head)}</select>
      <button>${d ? "Сохранить" : "Добавить отдел"}</button></form>
      ${items.map(x => `<a class="card" href="#departments/${x.id}"><b>${esc(x.name)}</b><br><small>Сотрудников: ${x.employees_count}</small></a>`).join("")}`;
    if (d) deleteButton("Удалить отдел", `departments/${d.id}/`, "departments");
    onSubmit("#department", async form => {
      const data = Object.fromEntries(form);
      data.head ||= null;
      await request(d ? `departments/${d.id}/` : "departments/", d ? "PATCH" : "POST", data);
      location.hash = "departments";
      if (!d) route();
    });
  },
});

pages.home = async function () {
  const [tasks, projects, notes] = await Promise.all(["tasks/", "projects/", "notifications/"].map(url => request(url)));
  const now = Date.now(), week = now + 7 * 24 * 3600 * 1000;
  const open = tasks.filter(t => t.status !== "done").sort((a, b) => (a.deadline ? Date.parse(a.deadline) : Infinity) - (b.deadline ? Date.parse(b.deadline) : Infinity));
  const late = open.filter(t => t.is_overdue);
  const soon = open.filter(t => t.deadline && !t.is_overdue && Date.parse(t.deadline) <= week);
  const review = open.filter(t => t.status === "review");
  const unread = notes.filter(n => !n.is_read).slice(0, 5);
  const hour = new Date().getHours();
  const hello = hour >= 5 && hour < 12 ? "Доброе утро" : hour >= 12 && hour < 18 ? "Добрый день" : hour >= 18 && hour < 23 ? "Добрый вечер" : "Доброй ночи";
  const scope = {employee: "Ваши задачи на сегодня и неделю", manager: "Что происходит в ваших проектах", admin: "Обзор по всей компании"}[me.role];
  const stat = (name, value, color) => `<div class="card" style="--c:var(--${color})">${name}<b>${value}</b></div>`;
  const list = (title, items, empty) => `<div class="card"><h3>${title}</h3>${items.map(t => `<a class="row" href="#tasks/${t.id}">
      <span><b>${esc(t.title)}</b><br><small>${esc(t.assignee_name || "Без исполнителя")}, ${esc(t.project_name)}</small></span>
      <span class="tag ${t.is_overdue ? "p3" : ""}">${date(t.deadline)}</span></a>`).join("") || `<small>${empty}</small>`}</div>`;
  app.innerHTML = `<div class="hero"><div><h2>${hello}, ${esc(me.first_name || me.username)}</h2>${scope}</div>
      <a class="hero-button" href="#tasks">Открыть доску</a></div>
    <div class="stats">${stat("Активные задачи", open.length, "in_progress")}${stat("На проверке", review.length, "review")}
      ${stat("Просроченные", late.length, "late")}${stat("Выполненные", tasks.length - open.length, "done")}</div>
    <div class="grid">${list("Просроченные", late, "Просроченных задач нет")}
      ${list("Срок на этой неделе", soon, "На этой неделе сроков нет")}
      ${boss() ? list("Ждут проверки", review, "Проверять пока нечего") : ""}
      <div class="card"><h3>Проекты в работе</h3>${projects.filter(p => p.status !== "completed").map(p =>
        `<a class="row column-row" href="#projects/${p.id}"><span>${esc(p.name)} <small>${p.progress}%</small></span>
         <progress value="${p.progress}" max="100"></progress></a>`).join("") || "<small>Нет активных проектов</small>"}</div>
      <div class="card"><h3>Новые уведомления</h3>${unread.map(n => `<a class="row" href="#notifications">${esc(n.message)}</a>`).join("") || "<small>Всё прочитано</small>"}</div>
    </div>`;
};

async function route() {
  const [page, id] = (location.hash.slice(1) || "home").split("/");
  try {
    if (!localStorage.getItem("token")) {
      $("#nav").innerHTML = "";
      return authPage(["register", "reset", "confirm"].includes(page) ? page : "login");
    }
    me = await request("users/me/");
    $("#nav").innerHTML = `<strong>TaskFlow</strong><a href="#home">Главная</a><a href="#tasks">Задачи</a><a href="#projects">Проекты</a><a href="#notifications">Уведомления</a>
      ${boss() ? '<a href="#reports">Отчёты</a>' : ""}${me.role === "admin" ? '<a href="#users">Сотрудники</a><a href="#departments">Отделы</a>' : ""}<a href="#profile">Профиль</a><a href="#" id="logout">Выйти (${esc(me.username)})</a>`;
    $("#logout").onclick = async e => {
      e.preventDefault();
      await request("users/logout/", "POST").catch(() => {});
      localStorage.removeItem("token");
      location.hash = "login";
    };
    document.querySelector(`#nav a[href="#${page}"]`)?.classList.add("active");
    const unread = (await request("notifications/")).filter(n => !n.is_read).length;
    if (unread) $('#nav a[href="#notifications"]').insertAdjacentHTML("beforeend", `<span class="badge">${unread}</span>`);
    await (pages[page] || pages.home)(id);
  } catch (error) { fail(error); }
}

addEventListener("hashchange", route);
route();
