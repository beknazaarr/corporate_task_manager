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
  app.innerHTML = `<h2>${title}</h2><form id="auth">${fields}<button>Отправить</button></form>
    <a href="#login">Вход</a> · <a href="#register">Регистрация</a> · <a href="#reset">Забыли пароль?</a>`;
  onSubmit("#auth", async form => {
    const data = Object.fromEntries(form);
    const url = {login: "login/", register: "register/", reset: "password-reset/", confirm: "password-reset/confirm/"}[page];
    const result = await request("users/" + url, "POST", data);
    if (page === "login") { localStorage.setItem("token", result.token); location.hash = "tasks"; }
    else location.hash = page === "reset" ? "confirm" : "login";
  });
}

async function taskForm(task) {
  const [projects, users] = await Promise.all([request("projects/"), request("users/")]);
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

function bindTaskForm(url, method) {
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
    const filter = sessionStorage.getItem("status") || "";
    const tasks = await request("tasks/?status=" + filter);
    app.innerHTML = `<h2>Задачи</h2>${boss() ? await taskForm() : ""}
      <p><select id="filter"><option value="">Все статусы</option>${options(STATUS, filter)}</select></p>
      ${tasks.map(t => `<a class="card ${t.is_overdue ? "late" : ""}" href="#tasks/${t.id}"><b>${esc(t.title)}</b><br>
        <small>${esc(t.project_name)} · ${STATUS[t.status]} · ${PRIORITY[t.priority]} · ${date(t.deadline)}</small></a>`).join("") || "Задач нет"}`;
    $("#filter").onchange = e => { sessionStorage.setItem("status", e.target.value); route(); };
    bindTaskForm("tasks/", "POST");
  },

  async projects(id) {
    const [projects, users] = await Promise.all([request("projects/"), boss() ? request("users/") : []]);
    const project = projects.find(p => p.id == id);
    const canEdit = project && (me.role === "admin" || project.manager === me.id);
    const form = `<form id="project">${field("name", "Название проекта", "text", project?.name)}
      <label>Участники (Ctrl для выбора нескольких)</label><select name="members" multiple>
      ${users.map(u => `<option value="${u.id}" ${project?.members.includes(u.id) ? "selected" : ""}>${esc(u.username)}</option>`).join("")}
      </select><button>Сохранить</button></form>`;
    app.innerHTML = id ? `<h2>${esc(project?.name)}</h2>${canEdit ? form : ""}` :
      `<h2>Проекты</h2>${boss() ? form : ""}` + projects.map(p => `<a class="card" href="#projects/${p.id}">
        <b>${esc(p.name)}</b><br><progress value="${p.progress}" max="100"></progress> ${p.progress}%</a>`).join("");
    onSubmit("#project", async data => {
      await request(id ? `projects/${id}/` : "projects/", id ? "PATCH" : "POST",
        {name: data.get("name"), members: data.getAll("members")});
      route();
    });
  },

  async notifications() {
    const items = await request("notifications/");
    app.innerHTML = `<h2>Уведомления</h2><button id="read">Прочитать все</button><p></p>` +
      items.map(n => `<a class="card" href="#tasks/${n.task}">${n.is_read ? esc(n.message) : `<b>${esc(n.message)}</b>`}
        <br><small>${date(n.created_at)}</small></a>`).join("");
    $("#read").onclick = () => request("notifications/read-all/", "POST").then(route).catch(fail);
  },

  async reports() {
    const [s, rows] = await Promise.all([request("reports/summary/"), request("reports/employees/")]);
    app.innerHTML = `<h2>Отчёты</h2><div class="card">Всего: ${s.total} · Выполнено: ${s.done} · Не выполнено: ${s.not_done} · Просрочено: ${s.overdue}</div>
      <table><tr><th>Сотрудник</th><th>Задач</th><th>Выполнено</th><th>С опозданием</th></tr>
      ${rows.map(r => `<tr><td>${esc(r.assignee__username)}</td><td>${r.total}</td><td>${r.done_percent}%</td><td>${r.late}</td></tr>`).join("")}</table>`;
  },
};

async function taskPage(id) {
  const [t, comments, files] = await Promise.all(
    [request(`tasks/${id}/`), request("comments/?task=" + id), request("attachments/")]);
  app.innerHTML = `<h2>${esc(t.title)}</h2><div class="card">${esc(t.description)}<br>
    <small>${esc(t.project_name)} · Исполнитель: ${esc(t.assignee_name || "не назначен")} · ${PRIORITY[t.priority]} · ${date(t.deadline)}</small></div>
    <p>Статус: <select id="status">${options(STATUS, t.status)}</select></p>${boss() ? await taskForm(t) : ""}
    <h3>Файлы</h3>${files.filter(f => f.task === t.id).map(f => `<p><a href="#" data-file="${f.id}">${esc(f.filename)}</a></p>`).join("")}
    <form id="upload"><input type="file" name="file" required><button>Загрузить</button></form>
    <h3>Комментарии</h3>${comments.map(c => `<div class="card"><small>${esc(c.author_name)} · ${date(c.created_at)}</small><br>${esc(c.text)}</div>`).join("")}
    <form id="comment"><textarea name="text" required></textarea><button>Отправить</button></form>`;
  $("#status").onchange = e => request(`tasks/${id}/`, "PATCH", {status: e.target.value}).then(route).catch(fail);
  bindTaskForm(`tasks/${id}/`, "PATCH");
  onSubmit("#upload", async data => { data.append("task", id); await request("attachments/", "POST", data); route(); });
  onSubmit("#comment", async data => { await request("comments/", "POST", {task: id, text: data.get("text")}); route(); });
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

async function route() {
  const [page, id] = (location.hash.slice(1) || "tasks").split("/");
  try {
    if (!localStorage.getItem("token")) {
      $("#nav").innerHTML = "";
      return authPage(["register", "reset", "confirm"].includes(page) ? page : "login");
    }
    me = await request("users/me/");
    $("#nav").innerHTML = `<a href="#tasks">Задачи</a><a href="#projects">Проекты</a><a href="#notifications">Уведомления</a>
      ${boss() ? '<a href="#reports">Отчёты</a>' : ""}<a href="#" id="logout">Выйти (${esc(me.username)})</a>`;
    $("#logout").onclick = async e => {
      e.preventDefault();
      await request("users/logout/", "POST").catch(() => {});
      localStorage.removeItem("token");
      location.hash = "login";
    };
    await (pages[page] || pages.tasks)(id);
  } catch (error) { fail(error); }
}

addEventListener("hashchange", route);
route();
