# REST API для системы управления спортивными клубами

Учебный серверный проект на Node.js, Express 5, Prisma 6 и PostgreSQL. API хранит клубы, тренеров, занятия и записи пользователей. Все запросы и ответы с телом используют JSON.

## Возможности и права

| Действие | Гость | user | admin |
|---|:---:|:---:|:---:|
| Регистрация и вход | Да | Да | Да |
| Просмотр клубов, тренеров, занятий | Да | Да | Да |
| Создание, изменение, удаление клубов | Нет | Нет | Да |
| Создание тренеров и занятий | Нет | Нет | Да |
| Просмотр собственных записей | Нет | Да | Да |
| Запись на занятие | Нет | Да | Да |
| Удаление своей записи | Нет | Да | Да |
| Удаление чужой записи | Нет | Нет | Да |

Публичная регистрация всегда присваивает `user`. Идентификатор владельца записи берётся из проверенного JWT. Поле `userId` в запросе не принимается. `passwordHash` никогда не входит в ответ API.

## ER-диаграмма

```mermaid
erDiagram
    User ||--o{ Booking : "создаёт"
    Club ||--o{ Coach : "нанимает"
    Club ||--o{ Session : "проводит"
    Coach ||--o{ Session : "ведёт"
    Session ||--o{ Booking : "содержит"
    User {
      int id PK
      string email UK
      string name
      string role
      string passwordHash
      datetime createdAt
    }
    Club {
      int id PK
      string name
      string city
      string description
      datetime createdAt
    }
    Coach {
      int id PK
      string name
      string specialty
      int clubId FK
    }
    Session {
      int id PK
      string title
      datetime startsAt
      int capacity
      int clubId FK
      int coachId FK
    }
    Booking {
      int id PK
      int userId FK
      int sessionId FK
      datetime createdAt
    }
```

Уникальность пары `Booking(userId, sessionId)` исключает повторную запись на одно занятие. Связи с дочерними объектами используют `Restrict`, поэтому удаление клуба, у которого есть тренеры или занятия, вернёт 409.

## Подготовка и запуск

1. Установите [Node.js LTS](https://nodejs.org/en/download/) и [PostgreSQL](https://www.postgresql.org/download/). Нужны Node.js 20.19 или новее и доступный сервер PostgreSQL.
2. Создайте базу: `CREATE DATABASE sports_clubs;` (например, в `psql` под пользователем `postgres`).
3. Скопируйте `.env.example` в `.env`. Укажите собственный пароль PostgreSQL в `DATABASE_URL`, случайный `JWT_SECRET` длиной не менее 32 символов, уникальный пароль администратора `SEED_ADMIN_PASSWORD` длиной не менее 12 символов. Не публикуйте `.env`.
4. Выполните `npm install`, `npm run db:generate`, `npm run db:migrate -- --name init`, `npm run db:seed`, `npm start`.
5. Сервер слушает `http://localhost:3000`, если `PORT` не изменён. Администратор создаётся только через локальный seed. Повторный seed не изменяет существующий аккаунт.
6. Запустите `npm test` для проверок, не требующих базы. Для полной демонстрации используйте запущенный PostgreSQL и последовательность запросов ниже.

Структура проекта: `src/routes` определяет URL и права, `src/controllers` проверяет входные JSON, `src/services` выполняет правила предметной области и запросы Prisma, `src/middleware` проверяет токен и обрабатывает ошибки, `src/config` содержит соединение и проверку окружения, `prisma` содержит схему и seed.

## Общие правила API

Базовый префикс: `/api`. Для запросов с телом передайте `Content-Type: application/json`. Защищённые запросы требуют `Authorization: Bearer <accessToken>`. Параметр `:id` — положительное целое число. Ответ об ошибке имеет форму `{"error":"сообщение"}`; ошибка валидации дополнительно содержит `details`. Коды: 200 — чтение/изменение/удаление, 201 — создание, 400 — неверные данные или JSON, 401 — нет/неверен токен, 403 — недостаточные права, 404 — нет ресурса, 409 — конфликт (дубликат, заполненное занятие или ограничение FK), 500 — внутренняя ошибка.

Примеры ниже показывают конкретные тела. Время занятий задаётся в ISO 8601 с часовым смещением, например `2030-05-20T18:00:00+05:00`. Идентификаторы в ответах примерные.

## Справочник маршрутов

| Метод и URL | Назначение | Доступ | Успех | Типичные ошибки |
|---|---|---|---|---|
| POST `/api/auth/register` | Регистрация | Все | 201 | 400, 409 |
| POST `/api/auth/login` | Вход | Все | 200 | 400, 401 |
| GET `/api/clubs` | Список клубов | Все | 200 | 500 |
| GET `/api/clubs/:id` | Клуб с тренерами и занятиями | Все | 200 | 400, 404 |
| POST `/api/clubs` | Создать клуб | admin | 201 | 400, 401, 403 |
| PATCH `/api/clubs/:id` | Изменить клуб | admin | 200 | 400, 401, 403, 404 |
| DELETE `/api/clubs/:id` | Удалить клуб | admin | 200 | 400, 401, 403, 404, 409 |
| GET `/api/coaches` | Список тренеров | Все | 200 | 500 |
| POST `/api/coaches` | Создать тренера | admin | 201 | 400, 401, 403, 404 |
| GET `/api/sessions` | Список занятий | Все | 200 | 500 |
| GET `/api/sessions/:id` | Одно занятие | Все | 200 | 400, 404 |
| POST `/api/sessions` | Создать занятие | admin | 201 | 400, 401, 403, 404 |
| GET `/api/bookings/me` | Мои записи | user, admin | 200 | 401 |
| POST `/api/bookings` | Записаться | user, admin | 201 | 400, 401, 404, 409 |
| DELETE `/api/bookings/:id` | Удалить запись | Владелец, admin | 200 | 400, 401, 403, 404 |

Во всех маршрутах возможен 500 при непредвиденном сбое сервера или базы. Для `GET` и `DELETE` тело запроса отсутствует; для всех ответов используется JSON. Параметры, которых нет в URL и примерах, не требуются.

### POST /api/auth/register

Заголовок: `Content-Type: application/json`. Параметров URL нет. Request Body: `{"email":"anna@example.test","name":"Анна","password":"longpass123"}`. Response Body (201): `{"id":2,"email":"anna@example.test","name":"Анна","role":"user"}`. Ошибки: 400 при неверных полях, 409 при повторном email. Поле `role` в запросе запрещено.

### POST /api/auth/login

Заголовок: `Content-Type: application/json`. Параметров URL нет. Request Body: `{"email":"anna@example.test","password":"longpass123"}`. Response Body (200): `{"accessToken":"<accessToken>","tokenType":"Bearer","expiresIn":3600,"user":{"id":2,"email":"anna@example.test","name":"Анна","role":"user"}}`. Ошибки: 400, 401. Токен действителен один час.

### GET /api/clubs

Заголовки не требуются. Параметров и Request Body нет. Response Body (200): `[{"id":1,"name":"Олимп","city":"Алматы","description":"Спортивный клуб","createdAt":"2030-05-01T00:00:00.000Z"}]`. Ошибка: 500.

### GET /api/clubs/:id

Параметр: `id` клуба, например `1`. Заголовки и Request Body не требуются. Response Body (200): `{"id":1,"name":"Олимп","city":"Алматы","description":"Спортивный клуб","createdAt":"2030-05-01T00:00:00.000Z","coaches":[{"id":1,"name":"Иван","specialty":"Плавание"}],"sessions":[{"id":1,"title":"Плавание","startsAt":"2030-05-20T13:00:00.000Z","capacity":20,"coachId":1}]}`. Ошибки: 400, 404.

### POST /api/clubs

Заголовки: `Content-Type: application/json`, `Authorization: Bearer <accessToken>`. Request Body: `{"name":"Олимп","city":"Алматы","description":"Спортивный клуб"}`. Response Body (201): `{"id":1,"name":"Олимп","city":"Алматы","description":"Спортивный клуб","createdAt":"2030-05-01T00:00:00.000Z"}`. Ошибки: 400, 401, 403. Доступ: admin.

### PATCH /api/clubs/:id

Параметр: `id` клуба. Заголовки: JSON и Bearer. Request Body (непустой): `{"city":"Астана"}`. Response Body (200): `{"id":1,"name":"Олимп","city":"Астана","description":"Спортивный клуб","createdAt":"2030-05-01T00:00:00.000Z"}`. Ошибки: 400, 401, 403, 404. Доступ: admin.

### DELETE /api/clubs/:id

Параметр: `id` клуба. Заголовок: Bearer. Request Body нет. Response Body (200): `{"message":"Клуб удалён"}`. Ошибки: 400, 401, 403, 404, 409. Доступ: admin. Перед удалением необходимо удалить зависимые записи или выбрать клуб без связей.

### GET /api/coaches

Заголовки, параметры и Request Body не требуются. Response Body (200): `[{"id":1,"name":"Иван","specialty":"Плавание","clubId":1,"club":{"id":1,"name":"Олимп"}}]`. Ошибка: 500.

### POST /api/coaches

Заголовки: JSON и Bearer. Request Body: `{"name":"Иван","specialty":"Плавание","clubId":1}`. Response Body (201): `{"id":1,"name":"Иван","specialty":"Плавание","clubId":1}`. Ошибки: 400, 401, 403, 404. Доступ: admin.

### GET /api/sessions

Заголовки, параметры и Request Body не требуются. Response Body (200): `[{"id":1,"title":"Плавание","startsAt":"2030-05-20T13:00:00.000Z","capacity":20,"clubId":1,"coachId":1,"club":{"id":1,"name":"Олимп"},"coach":{"id":1,"name":"Иван"},"_count":{"bookings":0}}]`. Ошибка: 500.

### GET /api/sessions/:id

Параметр: `id` занятия. Заголовки и Request Body не требуются. Response Body (200): `{"id":1,"title":"Плавание","startsAt":"2030-05-20T13:00:00.000Z","capacity":20,"clubId":1,"coachId":1,"club":{"id":1,"name":"Олимп"},"coach":{"id":1,"name":"Иван"},"_count":{"bookings":0}}`. Ошибки: 400, 404.

### POST /api/sessions

Заголовки: JSON и Bearer. Request Body: `{"title":"Плавание","startsAt":"2030-05-20T18:00:00+05:00","capacity":20,"clubId":1,"coachId":1}`. Response Body (201): `{"id":1,"title":"Плавание","startsAt":"2030-05-20T13:00:00.000Z","capacity":20,"clubId":1,"coachId":1}`. Ошибки: 400, 401, 403, 404. Тренер должен принадлежать указанному клубу. Доступ: admin.

### GET /api/bookings/me

Заголовок: Bearer. Параметров и Request Body нет. Response Body (200): `[{"id":1,"userId":2,"sessionId":1,"createdAt":"2030-05-02T10:00:00.000Z","session":{"id":1,"title":"Плавание","startsAt":"2030-05-20T13:00:00.000Z","club":{"id":1,"name":"Олимп"}}}]`. Ошибка: 401. Возвращаются только записи владельца токена.

### POST /api/bookings

Заголовки: JSON и Bearer. Request Body: `{"sessionId":1}`. Response Body (201): `{"id":1,"userId":2,"sessionId":1,"createdAt":"2030-05-02T10:00:00.000Z"}`. Ошибки: 400, 401, 404, 409. Проверяются дата, свободные места и отсутствие повторной записи.

### DELETE /api/bookings/:id

Параметр: `id` записи. Заголовок: Bearer. Request Body нет. Response Body (200): `{"message":"Запись удалена"}`. Ошибки: 400, 401, 403, 404. Владелец определяется по токену; admin может удалить любую запись.

## Последовательность проверки вручную

1. Войдите как администратор через `POST /api/auth/login` с `SEED_ADMIN_EMAIL` и `SEED_ADMIN_PASSWORD`. Сохраните токен.
2. Создайте клуб, тренера и будущее занятие указанными выше запросами с токеном администратора. Получите клуб по ID: в ответе должны быть `coaches` и `sessions`.
3. Зарегистрируйте обычного пользователя, выполните вход и сохраните его токен. Создайте запись на занятие и вызовите `GET /api/bookings/me`.
4. Повторите создание той же записи: ожидается 409. Вызовите `POST /api/clubs` без токена: 401; с токеном user: 403; с токеном admin: 201.
5. Измените созданный клуб через PATCH. Для проверки DELETE создайте пустой клуб и удалите его. Попытка удалить клуб с тренером вернёт 409.

## Проверка и ограничения

`npm test` проверяет HTTP-валидацию и доступ без базы. Для полной проверки CRUD и запросов Prisma необходим работающий PostgreSQL. Проект не реализует обновление и удаление тренеров или занятий; это не входит в минимальный обязательный CRUD основной сущности — клуба. Токен подписывается HS256 и истекает через час; в промышленной среде потребуются защищённый транспорт, управление секретами и дополнительные меры против перебора паролей.

## Использованные материалы

- [Node.js Documentation](https://nodejs.org/docs/latest/api/)
- [Express 5 Guide](https://expressjs.com/en/5x/guide/routing.html)
- [Prisma ORM v6: Prisma Schema](https://www.prisma.io/docs/orm/v6/prisma-schema/overview)
- [Prisma ORM v6: Migrate](https://www.prisma.io/docs/orm/v6/prisma-migrate/getting-started)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/current/)
- [JSON Web Token RFC 7519](https://www.rfc-editor.org/rfc/rfc7519)
