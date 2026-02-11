# To-Do App Backend

## Quick Start

```bash
npm install
cp .env.example .env   # fill in your MongoDB credentials and JWT secret
npm run dev             # starts on http://localhost:5000
```

## API Routes

### Auth (public)

| Method | URL | Body | Description |
|---|---|---|---|
| POST | `/api/auth/register` | `{ username, email, password }` | Create account, returns JWT |
| POST | `/api/auth/login` | `{ email, password }` | Login, returns JWT |
| GET | `/api/auth/me` | — | Get current user (requires token) |

### Tasks (all require `Authorization: Bearer <token>`)

| Method | URL | Body | Description |
|---|---|---|---|
| GET | `/api/tasks` | — | List your tasks |
| POST | `/api/tasks` | `{ title, description? }` | Create a task |
| GET | `/api/tasks/:id` | — | Get single task |
| PUT | `/api/tasks/:id` | `{ title?, description?, status? }` | Update a task |
| DELETE | `/api/tasks/:id` | — | Delete a task |

**Status values:** `Pending`, `In Progress`, `Completed`

### Query Parameters (GET /api/tasks)

```
?search=meeting                    # search title & description
?status=Completed                  # filter by status
?page=1&limit=10                   # pagination
?sortBy=createdAt&sortOrder=desc   # sorting (asc/desc)
```

All combinable: `?search=meeting&status=In+Progress&page=1&limit=5&sortBy=createdAt&sortOrder=asc`

### Health Check

```
GET /ping
```
