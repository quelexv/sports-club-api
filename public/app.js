const $ = (selector, root = document) => root.querySelector(selector);
const main = $('#main-content');
const modalRoot = $('#modal-root');
const sessionKey = 'sports-clubs-demo-session';
const views = { overview: 'Обзор', clubs: 'Клубы', sessions: 'Занятия', bookings: 'Мои записи', admin: 'Администрирование', activity: 'Журнал API' };
const state = {
  view: views[location.hash.slice(1)] ? location.hash.slice(1) : 'overview',
  clubs: [], coaches: [], sessions: [], bookings: [], logs: [],
  errors: [], loading: true, search: '', city: '', clubFilter: '',
  session: loadSession()
};

function loadSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
    if (value?.token && value?.user && value.expiresAt > Date.now()) return value;
  } catch { /* A malformed local session is ignored. */ }
  sessionStorage.removeItem(sessionKey);
  return null;
}
function setSession(value) {
  state.session = value;
  if (value) sessionStorage.setItem(sessionKey, JSON.stringify(value));
  else sessionStorage.removeItem(sessionKey);
  updateChrome();
}
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function formatDate(value, long = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Дата не указана';
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: long ? 'long' : 'short', year: long ? 'numeric' : undefined, hour: '2-digit', minute: '2-digit' }).format(date);
}
function recordsWord(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  return mod10 === 1 && mod100 !== 11 ? 'запись' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'записи' : 'записей';
}
function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, /password|accessToken|authorization/i.test(key) ? '[скрыто]' : sanitize(item)]));
  }
  return value;
}
function addLog(method, path, status, duration, request, response) {
  state.logs.unshift({ method, path: `/api${path}`, status, duration, request: sanitize(request), response: sanitize(response), time: new Date() });
  state.logs = state.logs.slice(0, 40);
  $('#log-count').textContent = String(state.logs.length);
  if (state.view === 'activity') render();
}
async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && state.session?.token) headers.Authorization = `Bearer ${state.session.token}`;
  const started = performance.now();
  let response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (error) {
    addLog(method, path, 'СЕТЬ', Math.round(performance.now() - started), body, { error: error.message });
    throw new Error('Нет соединения с сервером. Запустите API и обновите страницу.');
  }
  const data = await response.json().catch(() => ({}));
  addLog(method, path, response.status, Math.round(performance.now() - started), body, data);
  if (!response.ok) {
    if (response.status === 401 && auth && state.session) {
      setSession(null);
      state.bookings = [];
      toast('Срок действия входа истёк. Войдите снова.', 'error');
    }
    const detail = Array.isArray(data.details) ? `: ${data.details.map(item => `${item.field} — ${item.message}`).join('; ')}` : '';
    const error = new Error(`${data.error || `Ошибка HTTP ${response.status}`}${detail}`);
    error.status = response.status;
    throw error;
  }
  return data;
}
async function loadAll() {
  state.loading = true;
  render();
  const requests = [api('/clubs'), api('/coaches'), api('/sessions')];
  const results = await Promise.allSettled(requests);
  state.errors = [];
  ['clubs', 'coaches', 'sessions'].forEach((key, index) => {
    if (results[index].status === 'fulfilled') state[key] = results[index].value;
    else { state[key] = []; state.errors.push(results[index].reason.message); }
  });
  if (state.session) {
    try { state.bookings = await api('/bookings/me'); }
    catch (error) { state.bookings = []; state.errors.push(error.message); }
  } else state.bookings = [];
  state.loading = false;
  updateChrome();
  render();
}
function updateChrome() {
  const status = $('#api-status');
  status.className = `api-status ${state.errors.length ? 'error' : state.loading ? '' : 'ok'}`;
  status.lastElementChild.textContent = state.loading ? 'Проверка API' : state.errors.length ? 'Ошибка API / БД' : 'API работает';
  const authButton = $('#auth-button');
  authButton.textContent = state.session ? `${state.session.user.name} · ${state.session.user.role}` : 'Войти';
  $('#admin-nav').hidden = !state.session || state.session.user.role !== 'admin';
}
function showView(view) {
  if (!views[view]) view = 'overview';
  state.view = view;
  location.hash = view;
  document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  $('#breadcrumb-current').textContent = views[view];
  $('#sidebar').classList.remove('open');
  $('#menu-button').setAttribute('aria-expanded', 'false');
  $('.mobile-scrim')?.classList.remove('open');
  render();
  main.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function intro(kicker, title, sub, action = '') {
  return `<div class="page-intro"><div><p class="eyebrow">${kicker}</p><h1>${title}</h1><p>${sub}</p></div>${action}</div>`;
}
function empty(title, text, icon = '◌') {
  return `<div class="empty-state"><span class="empty-icon" aria-hidden="true">${icon}</span><strong>${title}</strong><p>${text}</p></div>`;
}
function errorBanner() {
  if (!state.errors.length) return '';
  return `<div class="error-panel" role="alert"><strong>Сервер не смог получить данные</strong>${escapeHtml(state.errors[0])}<br>Проверьте подключение PostgreSQL и параметры файла .env, затем нажмите «Обновить».</div>`;
}
function clubRow(club) {
  return `<div class="club-row"><div class="club-avatar" aria-hidden="true">${escapeHtml(club.name?.slice(0, 1).toUpperCase() || 'К')}</div><div class="club-main"><strong>${escapeHtml(club.name)}</strong><small>${escapeHtml(club.city)}</small></div><button class="mini-button row-action" data-action="club-detail" data-id="${club.id}">Подробнее</button></div>`;
}
function sessionRow(session, booking = null) {
  const starts = new Date(session.startsAt);
  const seats = session.capacity - (session._count?.bookings || 0);
  const past = starts <= new Date();
  const booked = state.bookings.some(item => item.sessionId === session.id);
  const action = booking
    ? `<button class="mini-button danger" data-action="cancel-booking" data-id="${booking.id}">Отменить</button>`
    : `<button class="mini-button" data-action="book" data-id="${session.id}" ${past || seats < 1 || booked ? 'disabled' : ''}>${past ? 'Прошло' : booked ? 'Вы записаны' : seats < 1 ? 'Нет мест' : 'Записаться'}</button>`;
  return `<div class="session-row"><div class="club-avatar" aria-hidden="true">◷</div><div class="session-main"><strong>${escapeHtml(session.title)}</strong><small>${escapeHtml(session.club?.name || '')} · ${escapeHtml(session.coach?.name || '')}<br>${escapeHtml(formatDate(session.startsAt, true))}</small></div><div class="row-meta">Мест<strong>${seats} / ${session.capacity}</strong></div>${action}</div>`;
}
function renderOverview() {
  const upcoming = state.sessions.filter(item => new Date(item.startsAt) > new Date());
  return `${intro('Панель проекта', 'Управление спортивными клубами', 'Живые данные из REST API: клубы, тренеры, занятия и записи.', '<button class="primary-button" data-action="refresh">Обновить данные</button>')}
    ${errorBanner()}${state.loading ? '<div class="loading"></div>' : ''}
    <div class="stats-grid"><div class="stat-card"><span class="stat-label">Клубы</span><span class="stat-value">${state.clubs.length}</span><span class="stat-foot">GET /api/clubs</span></div><div class="stat-card"><span class="stat-label">Тренеры</span><span class="stat-value">${state.coaches.length}</span><span class="stat-foot">GET /api/coaches</span></div><div class="stat-card"><span class="stat-label">Будущие занятия</span><span class="stat-value">${upcoming.length}</span><span class="stat-foot">GET /api/sessions</span></div></div>
    <div class="content-grid"><section class="panel"><div class="panel-heading"><div><h2>Ближайшие занятия</h2><p>Расписание и свободные места</p></div><button class="text-link" data-action="view" data-target="sessions">Все занятия</button></div><div class="panel-body session-list">${upcoming.length ? upcoming.slice(0, 5).map(item => sessionRow(item)).join('') : empty('Пока нет занятий', 'Администратор может добавить клуб, тренера и занятие.', '◷')}</div></section>
    <section class="panel"><div class="panel-heading"><div><h2>Клубы</h2><p>Данные из PostgreSQL</p></div><button class="text-link" data-action="view" data-target="clubs">Все клубы</button></div><div class="panel-body club-list">${state.clubs.length ? state.clubs.slice(0, 5).map(clubRow).join('') : empty('Клубов пока нет', 'После создания клуба он появится здесь.', '⌂')}</div></section></div>`;
}
function renderClubs() {
  const cities = [...new Set(state.clubs.map(item => item.city))].sort((a, b) => a.localeCompare(b, 'ru'));
  const clubs = state.clubs.filter(item => (!state.city || item.city === state.city) && `${item.name} ${item.city} ${item.description || ''}`.toLowerCase().includes(state.search.toLowerCase()));
  return `${intro('Каталог', 'Спортивные клубы', 'Откройте клуб, чтобы увидеть связанных тренеров и занятия.', state.session?.user.role === 'admin' ? '<button class="primary-button" data-action="view" data-target="admin">Добавить клуб</button>' : '')}${errorBanner()}
    <div class="toolbar"><input class="search-field" id="club-search" type="search" placeholder="Поиск клуба или города" aria-label="Поиск клубов" value="${escapeHtml(state.search)}"><select class="select-field" id="city-filter" aria-label="Фильтр по городу"><option value="">Все города</option>${cities.map(city => `<option value="${escapeHtml(city)}" ${state.city === city ? 'selected' : ''}>${escapeHtml(city)}</option>`).join('')}</select></div>
    <div class="catalog-grid">${clubs.length ? clubs.map(club => `<article class="club-card"><div class="card-top"><div class="club-avatar" aria-hidden="true">${escapeHtml(club.name?.slice(0, 1).toUpperCase() || 'К')}</div><span class="badge">${escapeHtml(club.city)}</span></div><h2>${escapeHtml(club.name)}</h2><p>${escapeHtml(club.description || 'Описание клуба пока не добавлено.')}</p><div class="card-footer"><span>Клуб #${club.id}</span><button class="mini-button" data-action="club-detail" data-id="${club.id}">Тренеры и занятия</button></div></article>`).join('') : empty('Клубы не найдены', state.clubs.length ? 'Попробуйте изменить поиск или фильтр.' : 'Администратор ещё не добавил клубы.', '⌂')}</div>`;
}
function renderSessions() {
  const sessions = state.sessions.filter(item => (!state.clubFilter || String(item.clubId) === state.clubFilter) && `${item.title} ${item.club?.name || ''} ${item.coach?.name || ''}`.toLowerCase().includes(state.search.toLowerCase()));
  return `${intro('Расписание', 'Занятия', 'Выберите занятие и запишитесь. Данные о местах приходят из API.', state.session?.user.role === 'admin' ? '<button class="primary-button" data-action="view" data-target="admin">Добавить занятие</button>' : '')}${errorBanner()}
    <div class="toolbar"><input class="search-field" id="session-search" type="search" placeholder="Поиск занятия, клуба или тренера" aria-label="Поиск занятий" value="${escapeHtml(state.search)}"><select class="select-field" id="club-filter" aria-label="Фильтр по клубу"><option value="">Все клубы</option>${state.clubs.map(item => `<option value="${item.id}" ${state.clubFilter === String(item.id) ? 'selected' : ''}>${escapeHtml(item.name)}</option>`).join('')}</select></div>
    <div class="catalog-grid">${sessions.length ? sessions.map(item => { const seats = item.capacity - (item._count?.bookings || 0); const past = new Date(item.startsAt) <= new Date(); const booked = state.bookings.some(booking => booking.sessionId === item.id); return `<article class="session-card"><div class="card-top"><span class="badge ${past ? 'gray' : seats < 1 ? 'amber' : ''}">${past ? 'Завершено' : seats < 1 ? 'Мест нет' : `${seats} мест`}</span><span class="section-note">#${item.id}</span></div><h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.club?.name || 'Клуб не указан')}</p><div class="session-detail"><div class="detail-line">◷ <b>${escapeHtml(formatDate(item.startsAt, true))}</b></div><div class="detail-line">♙ <b>${escapeHtml(item.coach?.name || 'Тренер не указан')}</b></div><div class="detail-line">▦ <b>Записано ${item._count?.bookings || 0} из ${item.capacity}</b></div></div><div class="card-footer"><span>${booked ? 'Есть в моих записях' : 'Запись через API'}</span><button class="mini-button" data-action="book" data-id="${item.id}" ${past || seats < 1 || booked ? 'disabled' : ''}>${past ? 'Прошло' : booked ? 'Вы записаны' : seats < 1 ? 'Нет мест' : 'Записаться'}</button></div></article>`; }).join('') : empty('Занятия не найдены', state.sessions.length ? 'Попробуйте другой поиск или клуб.' : 'Расписание пока пусто.', '◷')}</div>`;
}
function renderBookings() {
  if (!state.session) return `${intro('Личный кабинет', 'Мои записи', 'Здесь отображаются только занятия владельца токена.')}<section class="panel">${empty('Войдите, чтобы увидеть записи', 'После входа можно записаться на занятие и отменить свою запись.', '✓')}<div class="panel-body" style="text-align:center"><button class="primary-button" data-action="login">Войти или зарегистрироваться</button></div></section>`;
  const rows = state.bookings.map(item => `<div class="booking-row"><div class="club-avatar" aria-hidden="true">✓</div><div class="booking-main"><strong>${escapeHtml(item.session?.title || 'Занятие')}</strong><small>${escapeHtml(item.session?.club?.name || '')}<br>${escapeHtml(formatDate(item.session?.startsAt, true))}</small></div><button class="mini-button danger" data-action="cancel-booking" data-id="${item.id}">Отменить</button></div>`);
  return `${intro('Личный кабинет', 'Мои записи', 'GET /api/bookings/me возвращает записи текущего пользователя.', '<button class="secondary-button" data-action="view" data-target="sessions">Найти занятие</button>')}${errorBanner()}<section class="panel"><div class="panel-heading"><div><h2>Активные и прошедшие записи</h2><p>${state.bookings.length} ${recordsWord(state.bookings.length)}</p></div></div><div class="panel-body booking-list">${rows.length ? rows.join('') : empty('Вы ещё не записаны', 'Откройте расписание и выберите занятие.', '✓')}</div></section>`;
}
function clubOptions() { return state.clubs.map(item => `<option value="${item.id}">${escapeHtml(item.name)} · ${escapeHtml(item.city)}</option>`).join(''); }
function coachOptions() { return state.coaches.map(item => `<option value="${item.id}" data-club-id="${item.clubId}">${escapeHtml(item.name)} · ${escapeHtml(item.club?.name || '')}</option>`).join(''); }
function renderAdmin() {
  if (state.session?.user.role !== 'admin') return `${intro('Управление', 'Администрирование', 'Создание и изменение данных доступно администратору.')}<section class="panel">${empty('Требуется роль admin', 'Войдите под учётной записью администратора, созданной через seed.', '⚙')}</section>`;
  return `${intro('Управление данными', 'Администрирование', 'Формы ниже отправляют POST, PATCH и DELETE запросы к API.')}${errorBanner()}
    <p class="admin-section-title">Клубы</p><div class="two-col"><section class="panel form-panel"><h2>Создать клуб</h2><p class="hint">POST /api/clubs</p><form data-form="create-club" class="form-grid"><div class="form-field"><label for="club-name">Название</label><input id="club-name" name="name" required maxlength="120" placeholder="Олимп"></div><div class="form-field"><label for="club-city">Город</label><input id="club-city" name="city" required maxlength="120" placeholder="Алматы"></div><div class="form-field wide"><label for="club-description">Описание</label><textarea id="club-description" name="description" maxlength="500" placeholder="Кратко о клубе"></textarea></div><div class="form-actions wide"><button class="primary-button" type="submit">Создать клуб</button></div></form></section>
    <section class="panel form-panel"><h2>Изменить или удалить клуб</h2><p class="hint">PATCH и DELETE /api/clubs/:id</p><form data-form="edit-club" class="form-grid"><div class="form-field wide"><label for="edit-club-id">Клуб</label><select id="edit-club-id" name="id" required><option value="">Выберите клуб</option>${clubOptions()}</select></div><div class="form-field"><label for="edit-club-name">Название</label><input id="edit-club-name" name="name" required></div><div class="form-field"><label for="edit-club-city">Город</label><input id="edit-club-city" name="city" required></div><div class="form-field wide"><label for="edit-club-description">Описание</label><textarea id="edit-club-description" name="description" maxlength="500"></textarea></div><div class="form-actions wide button-row"><button class="secondary-button" type="submit">Сохранить изменения</button><button class="danger-button" type="button" data-action="delete-club">Удалить клуб</button></div></form></section></div>
    <p class="admin-section-title">Расписание</p><div class="two-col"><section class="panel form-panel"><h2>Добавить тренера</h2><p class="hint">POST /api/coaches</p><form data-form="create-coach" class="form-grid"><div class="form-field wide"><label for="coach-club">Клуб</label><select id="coach-club" name="clubId" required><option value="">Выберите клуб</option>${clubOptions()}</select></div><div class="form-field"><label for="coach-name">Имя тренера</label><input id="coach-name" name="name" required placeholder="Иван Петров"></div><div class="form-field"><label for="coach-specialty">Направление</label><input id="coach-specialty" name="specialty" required placeholder="Плавание"></div><div class="form-actions wide"><button class="primary-button" type="submit">Добавить тренера</button></div></form></section>
    <section class="panel form-panel"><h2>Создать занятие</h2><p class="hint">POST /api/sessions · тренер должен принадлежать клубу</p><form data-form="create-session" class="form-grid"><div class="form-field wide"><label for="session-title">Название занятия</label><input id="session-title" name="title" required placeholder="Групповое плавание"></div><div class="form-field"><label for="session-club">Клуб</label><select id="session-club" name="clubId" required><option value="">Выберите клуб</option>${clubOptions()}</select></div><div class="form-field"><label for="session-coach">Тренер</label><select id="session-coach" name="coachId" required><option value="">Выберите тренера</option>${coachOptions()}</select></div><div class="form-field"><label for="session-start">Дата и время</label><input id="session-start" name="startsAt" type="datetime-local" required></div><div class="form-field"><label for="session-capacity">Количество мест</label><input id="session-capacity" name="capacity" type="number" min="1" max="1000" value="20" required></div><div class="form-actions wide"><button class="primary-button" type="submit">Создать занятие</button></div></form></section></div>
    <p class="inline-note" style="margin-top:20px">API позволяет менять и удалять клубы. Для тренеров и занятий в этой версии предусмотрены создание и просмотр.</p>`;
}
function renderActivity() {
  const entries = state.logs.map(entry => `<article class="log-entry"><div class="log-top"><span class="method-tag ${entry.method}">${entry.method}</span><span class="log-path">${escapeHtml(entry.path)}</span><span class="log-status ${entry.status >= 200 && entry.status < 300 ? 'good' : 'bad'}">${entry.status}</span><span class="log-time">${entry.duration} мс</span></div><details><summary>Тело запроса и ответа · ${escapeHtml(entry.time.toLocaleTimeString('ru-RU'))}</summary><pre>${escapeHtml(JSON.stringify({ request: entry.request ?? null, response: entry.response }, null, 2))}</pre></details></article>`).join('');
  return `${intro('Наблюдение', 'Журнал API', 'Здесь видны реальные запросы этой страницы, HTTP-коды и ответы сервера.')}
    <div class="demo-actions"><button class="secondary-button" data-action="test-401">Показать 401 без токена</button>${state.session?.user.role === 'user' ? '<button class="secondary-button" data-action="test-403">Показать 403 для user</button>' : ''}<button class="secondary-button" data-action="refresh">Повторить GET-запросы</button><button class="ghost-button" data-action="clear-log">Очистить журнал</button></div>
    <p class="activity-intro">В журнале скрыты пароли и токены. Для проверки 403 войдите как обычный пользователь. Пробный запрос с пустым телом не меняет базу.</p><div class="activity-list">${entries || empty('Журнал пока пуст', 'Обновите данные или откройте каталог, чтобы увидеть запросы.', '⌘')}</div>`;
}
function render() {
  main.innerHTML = ({ overview: renderOverview, clubs: renderClubs, sessions: renderSessions, bookings: renderBookings, admin: renderAdmin, activity: renderActivity })[state.view]();
}
function toast(message, type = '') {
  const item = document.createElement('div');
  item.className = `toast ${type}`;
  item.textContent = message;
  $('#toast-region').append(item);
  setTimeout(() => item.remove(), 4700);
}
function showModal(title, subtitle, content, wide = false) {
  modalRoot.innerHTML = `<div class="modal-backdrop"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}"><div class="modal-header"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p></div><button type="button" class="modal-close" data-action="close-modal" aria-label="Закрыть">×</button></div><div class="modal-content">${content}</div></div></div>`;
  $('.modal-close', modalRoot).focus();
}
function closeModal() { modalRoot.innerHTML = ''; }
function showAuth(mode = 'login') {
  const isRegister = mode === 'register';
  showModal(isRegister ? 'Регистрация' : 'Вход в систему', 'Доступ к записи на занятия и личному кабинету', `<div class="tab-switch"><button type="button" data-action="auth-tab" data-mode="login" class="${!isRegister ? 'active' : ''}">Вход</button><button type="button" data-action="auth-tab" data-mode="register" class="${isRegister ? 'active' : ''}">Регистрация</button></div><form data-form="${isRegister ? 'register' : 'login'}" class="auth-form modal-form">${isRegister ? '<div class="form-field"><label for="auth-name">Ваше имя</label><input id="auth-name" name="name" autocomplete="name" required></div>' : ''}<div class="form-field"><label for="auth-email">Email</label><input id="auth-email" name="email" type="email" autocomplete="email" required></div><div class="form-field"><label for="auth-password">Пароль</label><input id="auth-password" name="password" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" minlength="${isRegister ? 8 : 1}" required></div><div class="form-error" role="alert"></div><button class="primary-button full-width" type="submit">${isRegister ? 'Создать аккаунт' : 'Войти'}</button></form>`);
}
async function showClub(id) {
  showModal('Загрузка клуба', 'GET /api/clubs/:id', '<div class="loading"></div>', true);
  try {
    const club = await api(`/clubs/${id}`);
    const coaches = club.coaches?.map(item => `<div class="detail-item"><strong>${escapeHtml(item.name)}</strong> — ${escapeHtml(item.specialty)}</div>`).join('') || '<p class="section-note">Тренеров пока нет.</p>';
    const sessions = club.sessions?.map(item => `<div class="detail-item"><strong>${escapeHtml(item.title)}</strong> — ${escapeHtml(formatDate(item.startsAt, true))}, ${item.capacity} мест</div>`).join('') || '<p class="section-note">Занятий пока нет.</p>';
    showModal(club.name, 'Связанные данные из одного запроса', `<p class="club-detail-meta">${escapeHtml(club.city)} · Клуб #${club.id}</p><p class="section-note">${escapeHtml(club.description || 'Описание не добавлено.')}</p><div class="detail-group"><h3>Тренеры (${club.coaches?.length || 0})</h3>${coaches}</div><div class="detail-group"><h3>Занятия (${club.sessions?.length || 0})</h3>${sessions}</div>`, true);
  } catch (error) { closeModal(); toast(error.message, 'error'); }
}
async function runAction(work, success) {
  try { await work(); if (success) toast(success, 'success'); await loadAll(); }
  catch (error) { toast(error.message, 'error'); }
}
async function submitForm(form) {
  const data = Object.fromEntries(new FormData(form));
  const submit = form.querySelector('[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    switch (form.dataset.form) {
      case 'login': {
        const result = await api('/auth/login', { method: 'POST', body: { email: data.email, password: data.password }, auth: false });
        setSession({ token: result.accessToken, user: result.user, expiresAt: Date.now() + result.expiresIn * 1000 });
        closeModal(); toast(`Вы вошли как ${result.user.name}`, 'success'); await loadAll(); break;
      }
      case 'register': {
        await api('/auth/register', { method: 'POST', body: { name: data.name, email: data.email, password: data.password }, auth: false });
        const result = await api('/auth/login', { method: 'POST', body: { email: data.email, password: data.password }, auth: false });
        setSession({ token: result.accessToken, user: result.user, expiresAt: Date.now() + result.expiresIn * 1000 });
        closeModal(); toast('Аккаунт создан, вход выполнен', 'success'); await loadAll(); break;
      }
      case 'create-club': await api('/clubs', { method: 'POST', body: { name: data.name.trim(), city: data.city.trim(), description: data.description.trim() || null } }); toast('Клуб создан', 'success'); await loadAll(); break;
      case 'edit-club': await api(`/clubs/${Number(data.id)}`, { method: 'PATCH', body: { name: data.name.trim(), city: data.city.trim(), description: data.description.trim() || null } }); toast('Клуб обновлён', 'success'); await loadAll(); break;
      case 'create-coach': await api('/coaches', { method: 'POST', body: { name: data.name.trim(), specialty: data.specialty.trim(), clubId: Number(data.clubId) } }); toast('Тренер добавлен', 'success'); await loadAll(); break;
      case 'create-session': {
        if (new Date(data.startsAt) <= new Date()) throw new Error('Укажите будущее время занятия.');
        await api('/sessions', { method: 'POST', body: { title: data.title.trim(), startsAt: new Date(data.startsAt).toISOString(), capacity: Number(data.capacity), clubId: Number(data.clubId), coachId: Number(data.coachId) } });
        toast('Занятие создано', 'success'); await loadAll(); break;
      }
    }
  } catch (error) {
    const box = $('.form-error', form);
    if (box) { box.textContent = error.message; box.classList.add('visible'); }
    else toast(error.message, 'error');
  } finally { if (submit && submit.isConnected) submit.disabled = false; }
}

document.addEventListener('click', async event => {
  const nav = event.target.closest('[data-view]');
  if (nav) { showView(nav.dataset.view); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'view') return showView(button.dataset.target);
  if (action === 'refresh') return loadAll();
  if (action === 'login') return showAuth();
  if (action === 'auth-tab') return showAuth(button.dataset.mode);
  if (action === 'close-modal') return closeModal();
  if (action === 'club-detail') return showClub(Number(button.dataset.id));
  if (action === 'book') {
    if (!state.session) { showAuth(); toast('Войдите, чтобы записаться на занятие.'); return; }
    return runAction(() => api('/bookings', { method: 'POST', body: { sessionId: Number(button.dataset.id) } }), 'Вы записаны на занятие');
  }
  if (action === 'cancel-booking') {
    if (!confirm('Отменить запись на занятие?')) return;
    return runAction(() => api(`/bookings/${Number(button.dataset.id)}`, { method: 'DELETE' }), 'Запись отменена');
  }
  if (action === 'delete-club') {
    const id = Number($('#edit-club-id')?.value);
    if (!id) return toast('Сначала выберите клуб.', 'error');
    const club = state.clubs.find(item => item.id === id);
    if (!confirm(`Удалить клуб «${club?.name || id}»? Клуб со связанными тренерами или занятиями API удалить не позволит.`)) return;
    return runAction(() => api(`/clubs/${id}`, { method: 'DELETE' }), 'Клуб удалён');
  }
  if (action === 'test-401') {
    try { await api('/bookings/me', { auth: false }); } catch (error) { toast(`Ответ API: ${error.status} — ${error.message}`); }
    return;
  }
  if (action === 'test-403') {
    try { await api('/clubs', { method: 'POST', body: {} }); } catch (error) { toast(`Ответ API: ${error.status} — ${error.message}`); }
    return;
  }
  if (action === 'clear-log') { state.logs = []; $('#log-count').textContent = '0'; render(); }
});
document.addEventListener('submit', event => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  submitForm(form);
});
document.addEventListener('input', event => {
  if (event.target.id === 'club-search' || event.target.id === 'session-search') {
    state.search = event.target.value;
    const pos = event.target.selectionStart;
    render();
    const replacement = $(`#${event.target.id}`);
    replacement?.focus(); replacement?.setSelectionRange(pos, pos);
  }
});
document.addEventListener('change', event => {
  if (event.target.id === 'city-filter') { state.city = event.target.value; render(); }
  if (event.target.id === 'club-filter') { state.clubFilter = event.target.value; render(); }
  if (event.target.id === 'edit-club-id') {
    const club = state.clubs.find(item => item.id === Number(event.target.value));
    $('#edit-club-name').value = club?.name || '';
    $('#edit-club-city').value = club?.city || '';
    $('#edit-club-description').value = club?.description || '';
  }
  if (event.target.id === 'session-club') {
    const clubId = event.target.value;
    const coachSelect = $('#session-coach');
    coachSelect.value = '';
    [...coachSelect.options].forEach(option => { if (option.value) option.hidden = option.dataset.clubId !== clubId; });
  }
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });
modalRoot.addEventListener('click', event => { if (event.target.classList.contains('modal-backdrop')) closeModal(); });
$('#refresh-button').addEventListener('click', loadAll);
$('#auth-button').addEventListener('click', () => {
  if (!state.session) return showAuth();
  if (confirm('Выйти из аккаунта?')) { setSession(null); state.bookings = []; toast('Вы вышли из аккаунта.'); showView('overview'); }
});
$('#menu-button').addEventListener('click', () => {
  const open = !$('#sidebar').classList.contains('open');
  $('#sidebar').classList.toggle('open', open);
  $('#menu-button').setAttribute('aria-expanded', String(open));
  let scrim = $('.mobile-scrim');
  if (!scrim) { scrim = document.createElement('div'); scrim.className = 'mobile-scrim'; document.body.append(scrim); scrim.addEventListener('click', () => { $('#sidebar').classList.remove('open'); scrim.classList.remove('open'); }); }
  scrim.classList.toggle('open', open);
});
window.addEventListener('hashchange', () => { const view = location.hash.slice(1); if (views[view] && view !== state.view) showView(view); });
showView(state.view);
loadAll();
