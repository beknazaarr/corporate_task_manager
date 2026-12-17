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
    const tasks = await request("tasks/");
    const card = t => `<a class="card task ${t.is_overdue && t.status !== "done" ? "late" : ""}" draggable="true" data-id="${t.id}" href="#tasks/${t.id}">
      <b>${esc(t.title)}</b><br><small>${esc(t.project_name)}<br>${esc(t.assignee_name || "Без исполнителя")}</small><br>
      <span class="tag p${t.priority}">${PRIORITY[t.priority]}</span><span class="tag date">${date(t.deadline)}</span></a>`;
    app.innerHTML = `<h2>Задачи</h2>${boss() ? await taskForm() : ""}<div class="board">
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
    $("#nav").innerHTML = `<strong>TaskFlow</strong><a href="#tasks">Задачи</a><a href="#projects">Проекты</a><a href="#notifications">Уведомления</a>
      ${boss() ? '<a href="#reports">Отчёты</a>' : ""}<a href="#" id="logout">Выйти (${esc(me.username)})</a>`;
    $("#logout").onclick = async e => {
      e.preventDefault();
      await request("users/logout/", "POST").catch(() => {});
      localStorage.removeItem("token");
      location.hash = "login";
    };
    document.querySelector(`#nav a[href="#${page}"]`)?.classList.add("active");
    await (pages[page] || pages.tasks)(id);
  } catch (error) { fail(error); }
}

addEventListener("hashchange", route);
route();
