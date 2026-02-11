# To-Do App — Backend

A production-grade REST API for a To-Do application, built with Node.js, Express, and MongoDB.

---

## Phase 1: Environment Setup and Basics

### Project Structure

```
todo-app/backend/
├── .env                  # Environment variables (secrets, config)
├── .env.example          # Template for other developers
├── .gitignore            # Keeps junk out of version control
├── package.json          # Project metadata, dependencies, scripts
├── node_modules/         # Installed packages (auto-generated)
└── src/
    ├── config/           # Database connection, app settings
    ├── controllers/      # Business logic for handling requests
    ├── middlewares/       # Reusable request pipeline functions
    ├── models/           # Data schema definitions (Mongoose)
    ├── routes/           # URL-to-controller mapping
    └── server.js         # Express entry point
```

### Why This Folder Structure?

This follows the **MVC (Model-View-Controller)** pattern adapted for APIs. The core principle: **each file has one job**.

| Folder | Purpose |
|---|---|
| `config/` | Centralized configuration (DB connections, app settings). Keeps secrets and setup logic isolated from business code. |
| `controllers/` | Business logic for handling requests. Separates "what to do" from "how to route". |
| `models/` | Data schema definitions. Single source of truth for your data shape. |
| `routes/` | URL-to-controller mapping. Keeps routing declarative and easy to scan. |
| `middlewares/` | Reusable request pipeline functions (auth checks, logging, error handling). |
| `server.js` | Entry point. Should be thin — it just wires things together and starts listening. |

**Why does this matter?** When you have 50+ files, you need to find things fast. A developer new to the project should be able to guess where any piece of logic lives. This structure also makes it easy to test individual pieces in isolation.

### Dependencies

| Package | Type | Purpose |
|---|---|---|
| `express` | Production | Web framework — handles HTTP routing, middleware pipeline, and request/response management. Minimal and unopinionated. |
| `mongoose` | Production | ODM (Object Document Mapper) for MongoDB. Gives you schema validation, type casting, and a clean query API instead of writing raw MongoDB queries. |
| `dotenv` | Production | Loads environment variables from a `.env` file into `process.env`. Keeps secrets out of code. This follows the [12-factor app](https://12factor.net/config) methodology. |
| `nodemon` | Development | Auto-restarts the server when files change. Saves you from manually stopping and restarting during development. |

**Why no `body-parser`?** Express 4.16+ has `express.json()` and `express.urlencoded()` built-in. The separate `body-parser` package is no longer needed.

### npm Scripts

| Command | What It Does | When To Use |
|---|---|---|
| `npm start` | Runs `node src/server.js` | Production — plain Node, no extras. |
| `npm run dev` | Runs `nodemon src/server.js` | Development — auto-restarts on file changes. |

### Key Concepts

#### Environment Variables (`.env`)

Hardcoding values like port numbers, database URLs, and API keys directly in code is a security risk and makes deployment painful. With `.env`:

- Different environments (dev, staging, production) use different `.env` files with different values.
- Secrets never get committed to Git (`.env` is in `.gitignore`).
- Any team member can configure their local setup without changing code.

`dotenv.config()` is called at the very top of `server.js`, **before any other imports**. This is critical because environment variables need to be available before any module that reads `process.env` gets imported. If you import a config file that reads `process.env.MONGODB_URI` before dotenv loads, you'll get `undefined`.

The `.env.example` file is committed to Git and serves as a template — it shows what variables are needed without exposing actual secret values.

#### Express Middleware

```
Request → express.json() → express.urlencoded() → Route Handler → Response
```

Middleware functions sit in the request pipeline. Each one can read/modify the request, read/modify the response, or pass control to the next middleware.

- **`express.json()`** — Parses incoming JSON request bodies and puts the result in `req.body`. Without this, `req.body` would be `undefined` for JSON POST/PUT requests.
- **`express.urlencoded({ extended: true })`** — Parses URL-encoded form data (like HTML form submissions). `extended: true` allows parsing of nested objects.

#### Health Check Endpoint (`/ping`)

The `/ping` route is a health check. It seems trivial, but it's essential in production:

- **Load balancers** (AWS ALB, Nginx) hit health endpoints to determine if a server instance is alive. If it stops responding, traffic is routed elsewhere.
- **Monitoring tools** (Datadog, UptimeRobot) poll health endpoints to alert you when something goes down.
- **It has no dependencies** — no database calls, no external services. This means it can confirm the process is running even if the database is down.

#### Port Configuration

The server reads `PORT` from environment variables with a fallback to `5000`:
- In production (Heroku, AWS, etc.), the platform assigns a port via the `PORT` environment variable. You **must** use it.
- Locally, `5000` is the default. Port `3000` is often taken by frontend dev servers (React, Vite), so `5000` is a common convention for backends.

---

## Phase 2: Database Design and Connection

### Files Created

| File | Purpose |
|---|---|
| `src/config/db.js` | Mongoose connection logic — a single reusable function to connect to MongoDB. |
| `src/models/task.js` | Task schema and model — defines the shape and rules for task documents. |

### Database Connection (`config/db.js`)

#### Why wrap the connection in an async function?

`mongoose.connect()` returns a Promise. By wrapping it in an `async` function, we can:
- **`await`** the connection before starting the server (no requests should be served if the DB is unreachable).
- **`try/catch`** to handle connection failures gracefully.
- **`process.exit(1)`** on failure — this is intentional. If the database is unreachable, the server can't do anything useful. Exiting with code `1` (error) tells the process manager (PM2, Docker, Kubernetes) to restart the process. This is the standard pattern for unrecoverable startup failures.

#### Why connect before `app.listen()`?

In `server.js`, we call `await connectDB()` before starting the HTTP server. This is a **deliberate ordering choice**:

```
1. Load environment variables  (dotenv.config)
2. Connect to database         (connectDB)     ← must succeed
3. Start HTTP server           (app.listen)    ← only if DB is ready
```

If we started the server first and the DB connection failed, we'd be accepting requests that would all fail with database errors. Connecting first means the server only accepts traffic when it's actually ready to serve.

#### Why `mongoose.connect()` with no options?

Older Mongoose versions (< 6) required options like `useNewUrlParser`, `useUnifiedTopology`, etc. Mongoose 6+ (we're using 9.x) has these enabled by default. You'll see these options in many tutorials — they're no longer needed.

### Task Model (`models/task.js`)

#### What is a Schema?

MongoDB is schemaless — you can throw any shape of data into it. This is powerful but dangerous. In production, you want predictability. Mongoose schemas enforce structure on top of MongoDB:

- Define which fields exist and their types.
- Set validation rules (required, maxlength, enum).
- Define defaults so you don't have to set every field manually.

Without a schema, a typo like `stauts: "Pending"` would silently create a new field instead of failing. With a schema, it gets ignored (or you can configure strict mode to throw an error).

#### Schema Fields Explained

| Field | Type | Why |
|---|---|---|
| `title` | String, required | Every task needs a title. `required: [true, "message"]` gives a custom error message instead of the generic Mongoose one. |
| `description` | String, optional | Not every task needs a long description. Defaults to empty string. |
| `status` | String, enum | Restricts values to exactly `["Pending", "In Progress", "Completed"]`. If someone sends `status: "Done"`, Mongoose rejects it with the custom error message `"Done is not a valid status"`. This is how you enforce business rules at the data layer. |

#### `trim: true`

Strips leading/trailing whitespace. Without it, `"  Buy groceries  "` would be stored as-is, causing ugly display and unreliable searches. This is a small thing that prevents real bugs.

#### `maxlength`

Prevents abuse. Without length limits, someone could send a 10MB title string and bloat your database. Always set upper bounds on string fields.

#### `timestamps: true`

This is a Mongoose shortcut that automatically adds two fields:
- **`createdAt`** — Set once when the document is created. Never changes.
- **`updatedAt`** — Updated automatically every time the document is modified via Mongoose.

This replaces the manual approach of defining these fields yourself and remembering to update `updatedAt` on every save. Less code, fewer bugs.

#### `mongoose.model("Task", taskSchema)`

This does two things:
1. Creates a **model** — a constructor function that lets you create, read, update, and delete Task documents.
2. Maps to a MongoDB **collection** — Mongoose automatically lowercases and pluralizes the name, so `"Task"` maps to the `tasks` collection in MongoDB.

### Updated Project Structure

```
src/
├── config/
│   └── db.js             # Database connection function
├── controllers/          # (Ready for Phase 3)
├── middlewares/           # (Ready for Phase 4)
├── models/
│   └── task.js           # Task schema and model
├── routes/               # (Ready for Phase 3)
└── server.js             # Entry point — now connects to DB before starting
```

### How `server.js` Changed

The server startup is now wrapped in an `async` function called `startServer()`. This is because we need to `await` the database connection before starting the HTTP listener. Top-level `await` isn't available in CommonJS modules (which we're using with `require`), so wrapping in an async function is the standard approach.

---

## Phase 3: CRUD Operations

### Files Created

| File | Purpose |
|---|---|
| `src/controllers/taskController.js` | Business logic — the functions that actually create, read, update, and delete tasks. |
| `src/routes/taskRoutes.js` | Route definitions — maps HTTP methods and URLs to controller functions. |

### The Route → Controller Pattern

This is the core architectural pattern for Express APIs. The request flows like this:

```
Client Request
    ↓
server.js          →  app.use("/api/tasks", taskRoutes)
    ↓
taskRoutes.js      →  router.route("/").post(createTask)
    ↓
taskController.js  →  createTask(req, res) { ... }
    ↓
task.js (model)    →  Task.create({ title, description })
    ↓
MongoDB
```

**Why separate routes from controllers?**

Routes answer: "What URL and HTTP method trigger this action?"
Controllers answer: "What actually happens when that action is triggered?"

You could put all the logic in the routes file, but then your routes file becomes 500 lines of mixed routing and business logic. Separating them means:
- Routes stay short and scannable (our entire routes file is 9 lines of logic).
- Controllers can be unit-tested without spinning up an Express server.
- Multiple routes could reuse the same controller logic if needed.

### API Endpoints

| Method | URL | Purpose | Success Code |
|---|---|---|---|
| POST | `/api/tasks` | Create a new task | 201 |
| GET | `/api/tasks` | Fetch all tasks | 200 |
| GET | `/api/tasks/:id` | Fetch a single task by ID | 200 |
| PUT | `/api/tasks/:id` | Update a task | 200 |
| DELETE | `/api/tasks/:id` | Delete a task | 200 |

### Controller Deep Dive

#### `Task.create()` vs `new Task()` + `.save()`

Both work. `Task.create({ title, description })` is shorthand for:
```js
const task = new Task({ title, description });
await task.save();
```

`Task.create()` is cleaner for simple inserts. Use `new Task()` + `.save()` when you need to modify the document before saving.

#### `Task.find()` and `.sort({ createdAt: -1 })`

`Task.find()` with no arguments returns all documents in the collection. `.sort({ createdAt: -1 })` sorts by creation date in descending order (newest first). `-1` means descending, `1` means ascending.

#### `Task.findById(req.params.id)`

`req.params.id` comes from the `:id` in the route URL `/api/tasks/:id`. Express extracts URL segments prefixed with `:` and puts them in `req.params`. So a request to `/api/tasks/abc123` gives `req.params.id === "abc123"`.

`findById` is Mongoose shorthand for `findOne({ _id: id })`.

#### `Task.findByIdAndUpdate()` options

```js
Task.findByIdAndUpdate(id, updateData, { new: true, runValidators: true })
```

- **`new: true`** — By default, Mongoose returns the document as it was **before** the update. `new: true` makes it return the updated version. Without this, your API would respond with stale data (confusing for the client).
- **`runValidators: true`** — By default, Mongoose only runs schema validators on `create`, not on `update`. This means someone could send `status: "InvalidValue"` in an update and it would be accepted. `runValidators: true` forces validation on updates too. This is a common gotcha.

#### `Task.findByIdAndDelete()`

Finds the document and deletes it in one atomic operation. Returns the deleted document (or `null` if not found). We check for `null` to return a 404.

### HTTP Status Codes Used

| Code | Meaning | When We Use It |
|---|---|---|
| 200 | OK | Successful GET, PUT, DELETE |
| 201 | Created | Successful POST (a new resource was created) |
| 400 | Bad Request | Invalid input — missing title, bad status value, malformed ID |
| 404 | Not Found | Valid ID format but no document with that ID exists |
| 500 | Internal Server Error | Unexpected server-side failures |

**Why 201 for POST and not 200?** The HTTP spec distinguishes between "I did what you asked" (200) and "I created something new as a result" (201). Using the right codes helps clients handle responses correctly and follows REST conventions.

### Error Handling: CastError

When someone sends an invalid MongoDB ObjectId (like `/api/tasks/not-a-real-id`), Mongoose throws a `CastError`. We catch this specifically and return a 400 with a clear message instead of letting it bubble up as a generic 500 error.

### `router.route()` chaining

```js
router.route("/").get(getTasks).post(createTask);
router.route("/:id").get(getTaskById).put(updateTask).delete(deleteTask);
```

This is Express's way of grouping methods on the same path. It's equivalent to:
```js
router.get("/", getTasks);
router.post("/", createTask);
router.get("/:id", getTaskById);
router.put("/:id", updateTask);
router.delete("/:id", deleteTask);
```

The chained version is more concise and makes it clear which methods a path supports at a glance.

### Mounting Routes with `app.use()`

In `server.js`:
```js
app.use("/api/tasks", taskRoutes);
```

This sets a **base path prefix**. Every route defined in `taskRoutes.js` is relative to `/api/tasks`. So `router.route("/")` becomes `/api/tasks/` and `router.route("/:id")` becomes `/api/tasks/:id`.

**Why prefix with `/api`?** Convention. It separates API routes from other routes (like serving static files or frontend HTML). If you later add a frontend served from the same server, `/api/*` is clearly the backend, and everything else is the frontend.

### Consistent Response Format

Every endpoint returns the same JSON shape:
```json
{ "success": true, "data": { ... } }
{ "success": false, "error": "message" }
```

This matters because frontend developers can write a single response handler. They always check `success` first, then either read `data` or display `error`. Without a consistent format, every endpoint becomes a special case.

### Updated Project Structure

```
src/
├── config/
│   └── db.js                   # Database connection
├── controllers/
│   └── taskController.js       # CRUD business logic
├── middlewares/                 # (Ready for Phase 4)
├── models/
│   └── task.js                 # Task schema and model
├── routes/
│   └── taskRoutes.js           # Task API route definitions
└── server.js                   # Entry point — mounts routes
```

---

## Phase 4: Advanced Features

### Files Created

| File | Purpose |
|---|---|
| `src/middlewares/validate.js` | Generic validation middleware — wraps any Joi schema. |
| `src/middlewares/errorHandler.js` | Centralized error handling — one place for all error formatting. |
| `src/middlewares/logger.js` | Request logger — logs method, URL, status code, and response time. |
| `src/validations/taskValidation.js` | Joi schemas for create and update task requests. |

### Validation with Joi

#### Why Joi instead of just Mongoose validation?

Mongoose validates at the **database layer** — when you call `.create()` or `.save()`. Joi validates at the **request layer** — before the request even reaches your controller. This matters because:

1. **Fail fast.** Why make a database call if the input is clearly invalid? Joi catches bad input at the door.
2. **Better error messages.** Mongoose errors are technical (`ValidationError: Task validation failed`). Joi errors are human-readable and customizable (`"Title is required"`).
3. **Separation of concerns.** The model defines what the data *looks like* in the database. Joi defines what the API *accepts* from clients. These can differ (e.g., you might accept a `password` field in the request but never store it as-is in the model).

#### The validate middleware pattern

```js
const validate = (schema) => {
  return (req, res, next) => { ... };
};
```

This is a **higher-order function** — a function that returns a function. It takes a Joi schema as an argument and returns an Express middleware. This means you can reuse the same validate function with different schemas:

```js
router.post("/", validate(createTaskSchema), createTask);
router.put("/:id", validate(updateTaskSchema), updateTask);
```

The middleware runs **before** the controller. If validation fails, it responds with 400 and never calls `next()`, so the controller is never reached.

#### `abortEarly: false`

By default, Joi stops at the first error. With `abortEarly: false`, it collects **all** errors and returns them at once. This is better UX — the client can fix all issues in one go instead of playing whack-a-mole.

#### Create vs Update schemas

- **Create**: `title` is `required()`. You must provide it.
- **Update**: `title` is `optional()`, but the entire object must have `.min(1)` — at least one field must be present. This prevents empty PUT requests that do nothing.

### Centralized Error Handling

#### The problem it solves

In Phase 3, every controller function had its own try/catch with duplicated error formatting:

```js
// This was in every single controller function:
if (error.name === "CastError") {
  return res.status(400).json({ success: false, error: "Invalid task ID format" });
}
res.status(500).json({ success: false, error: error.message });
```

This is a DRY violation. If you want to change the error format, you'd have to update 5 functions.

#### How it works

Express has a special convention for error-handling middleware: **4 parameters** instead of 3.

```js
// Regular middleware: (req, res, next)
// Error middleware:   (err, req, res, next)  ← 4 params
```

Express recognizes the 4-parameter signature and only calls this middleware when an error is thrown or `next(error)` is called. This is why the error handler **must** be registered **after** all routes in `server.js` — it catches errors that bubble up from route handlers.

#### `next(error)` in controllers

Instead of formatting errors in every controller, we now just call `next(error)`:

```js
} catch (error) {
  next(error);  // passes to errorHandler middleware
}
```

For known errors (like "task not found"), we create an error with a custom `statusCode`:

```js
const error = new Error("Task not found");
error.statusCode = 404;
throw error;
```

The error handler reads `err.statusCode` and falls back to 500 if none is set.

#### Stack traces in development only

```js
...(process.env.NODE_ENV === "development" && { stack: err.stack })
```

This uses the spread operator with a conditional. In development, you see the full stack trace (helpful for debugging). In production, it's hidden (stack traces expose file paths and internal structure — a security risk).

### Request Logger Middleware

#### How it measures response time

```js
const start = Date.now();
res.on("finish", () => {
  const duration = Date.now() - start;
  console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`);
});
next();
```

The key trick is `res.on("finish", ...)`. The `finish` event fires when Express is done sending the response. By recording `Date.now()` at the start and again at finish, we get the total processing time.

`next()` is called immediately — the logger doesn't block the request. It just sets up the "finish" listener and moves on.

#### Output format

```
GET /api/tasks?page=1&limit=2 200 - 33ms
POST /api/tasks 201 - 41ms
GET /api/tasks/not-a-real-id 400 - 2ms
```

In production, you'd replace `console.log` with a proper logging library like Winston or Pino that writes to files, supports log levels, and outputs structured JSON.

### Pagination

#### Why paginate?

Without pagination, `GET /api/tasks` returns **every task in the database**. With 10 tasks, that's fine. With 100,000 tasks, you're sending megabytes of JSON, consuming memory, and crushing response times. Pagination returns data in chunks.

#### How it works

```
GET /api/tasks?page=2&limit=5
```

- `page=2` — Return the second page.
- `limit=5` — Each page has 5 items.
- `skip = (page - 1) * limit = 5` — Skip the first 5 items.

Mongoose uses `.skip(5).limit(5)` to fetch items 6-10.

#### Safety bounds

```js
const page = Math.max(1, parseInt(req.query.page) || 1);
const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
```

- Page can't go below 1.
- Limit is clamped between 1 and 100. Without a max, a client could send `?limit=1000000` and defeat the purpose of pagination.
- If query params are missing or non-numeric, defaults are page=1, limit=10.

#### Pagination metadata

The response includes:
```json
{
  "pagination": {
    "currentPage": 2,
    "totalPages": 5,
    "totalItems": 23,
    "limit": 5
  }
}
```

This lets the frontend know if there are more pages, how to build "Page 1 of 5" UI, and whether to show Next/Previous buttons.

#### `Promise.all` for parallel queries

```js
const [tasks, total] = await Promise.all([
  Task.find(filter).sort(...).skip(skip).limit(limit),
  Task.countDocuments(filter),
]);
```

We need two pieces of data: the tasks for the current page, and the total count (for calculating `totalPages`). These two queries are independent, so `Promise.all` runs them in parallel instead of sequentially. This halves the wait time.

### Sorting

```
GET /api/tasks?sortBy=createdAt&sortOrder=desc
```

#### Allowed sort fields

```js
const allowedSortFields = ["createdAt", "updatedAt", "status", "title"];
const sortField = allowedSortFields.includes(sortBy) ? sortBy : "createdAt";
```

We whitelist which fields can be sorted. Without this, a client could send `?sortBy=password` or any arbitrary field. The whitelist prevents unexpected behavior and potential security issues (like timing attacks that reveal field existence).

#### Computed sort key: `{ [sortField]: sortOrder }`

The square brackets create a **computed property name**. If `sortField` is `"createdAt"` and `sortOrder` is `-1`, this evaluates to `{ createdAt: -1 }`.

### Filtering

```
GET /api/tasks?status=Completed
```

The filter object is built dynamically:

```js
const filter = {};
if (req.query.status) {
  filter.status = req.query.status;
}
```

This is passed to both `Task.find(filter)` and `Task.countDocuments(filter)` so that pagination metadata is accurate for the filtered set.

### Middleware Order in `server.js`

The order middlewares are registered matters:

```
1. express.json()       — Parse request body (needed by everything below)
2. express.urlencoded() — Parse form data
3. logger               — Log every request (runs first, measures total time)
4. Routes               — Handle business logic
5. errorHandler         — Catch any errors from routes (must be LAST)
```

If the error handler were registered before the routes, it would never catch route errors. If the logger were after the routes, it wouldn't capture the request.

### Updated Project Structure

```
src/
├── config/
│   └── db.js                     # Database connection
├── controllers/
│   └── taskController.js         # CRUD logic + pagination/sorting/filtering
├── middlewares/
│   ├── errorHandler.js           # Centralized error formatting
│   ├── logger.js                 # Request logging
│   └── validate.js               # Joi validation wrapper
├── models/
│   └── task.js                   # Task schema
├── routes/
│   └── taskRoutes.js             # Routes with validation middleware
├── validations/
│   └── taskValidation.js         # Joi schemas for task operations
└── server.js                     # Entry point — middleware pipeline
```

---

## Phase 5: Authentication and Authorization

### Files Created

| File | Purpose |
|---|---|
| `src/models/user.js` | User schema with password hashing built in. |
| `src/controllers/authController.js` | Register, login, and get-current-user logic. |
| `src/middlewares/auth.js` | JWT verification middleware — protects routes. |
| `src/routes/authRoutes.js` | Auth endpoint definitions. |
| `src/validations/authValidation.js` | Joi schemas for register and login requests. |

### New Dependencies

| Package | Purpose |
|---|---|
| `bcryptjs` | Hashes passwords before storing them. Pure JavaScript implementation of bcrypt — no native compilation needed, works on all platforms. |
| `jsonwebtoken` | Creates and verifies JWT tokens for stateless authentication. |

### How Authentication Works (The Full Flow)

```
REGISTER:
Client sends { username, email, password }
  → Joi validates the input
  → Controller checks for duplicate email/username
  → User.create() triggers pre-save hook → bcrypt hashes the password
  → JWT token is generated with user's ID
  → Response: { user, token }

LOGIN:
Client sends { email, password }
  → Joi validates the input
  → Controller finds user by email (with password field included)
  → bcrypt.compare() checks the password against the stored hash
  → JWT token is generated
  → Response: { user, token }

PROTECTED REQUEST:
Client sends request with header: Authorization: Bearer <token>
  → protect middleware extracts the token
  → jwt.verify() decodes it and checks signature + expiry
  → User is looked up by the decoded ID
  → req.user is set → next() is called → controller runs
```

### User Model Deep Dive

#### `select: false` on password

```js
password: {
  type: String,
  select: false,
}
```

By default, every query (`User.find()`, `User.findById()`) will **exclude** the password field. This is a safety net — you never accidentally send a password hash to the client. When you actually need the password (during login), you explicitly ask for it with `.select("+password")`.

#### `unique: true`

This creates a MongoDB unique index on `username` and `email`. The database itself will reject duplicates. But we also check manually before creating (with `findOne`) to provide a cleaner error message — MongoDB's duplicate key error is cryptic.

#### `lowercase: true` on email

Stores emails in lowercase. Without it, `Saurabh@test.com` and `saurabh@test.com` would be treated as different users.

#### Pre-save hook for password hashing

```js
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});
```

This runs **before every save**. The key detail is `this.isModified("password")` — without it, the password would be re-hashed every time any field is updated (hashing an already-hashed password would corrupt it).

Note: In Mongoose 7+, async pre-hooks don't receive a `next` callback. You just return normally or throw an error. Older tutorials will show `next()` calls — those will throw `next is not a function` in modern Mongoose.

#### `bcrypt.genSalt(10)` — What is 10?

The number 10 is the **salt rounds** (cost factor). It determines how many times the hashing algorithm runs. Higher = slower = more secure. 10 is the standard default — it takes about 100ms per hash. Going to 12 makes it ~4x slower. This slowness is intentional — it makes brute-force attacks impractical.

#### Instance method `comparePassword`

```js
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};
```

This is a Mongoose instance method — it's available on every user document. `bcrypt.compare()` handles extracting the salt from the stored hash and comparing correctly. You never need to manually deal with salts.

### JWT (JSON Web Token)

#### What is a JWT?

A JWT is a signed string with 3 parts separated by dots: `header.payload.signature`

- **Header**: Algorithm used (HS256) and token type (JWT).
- **Payload**: Your data — in our case, `{ id: userId, iat: issuedAt, exp: expiresAt }`.
- **Signature**: Created by signing header+payload with your `JWT_SECRET`. This prevents tampering.

The token is **not encrypted** — anyone can decode the payload. It's **signed**, meaning if someone changes the payload, the signature won't match and `jwt.verify()` will reject it.

#### Why JWT instead of sessions?

- **Stateless**: The server doesn't store session data. The token itself contains everything needed. This means you can scale to multiple servers without session synchronization.
- **Frontend-friendly**: The client stores the token (localStorage, cookies) and sends it with every request. No server-side session store needed.

#### `JWT_SECRET`

This is the key used to sign tokens. If someone gets your secret, they can forge tokens for any user. In production, use a long random string (32+ characters) and never commit it to code.

#### `JWT_EXPIRES_IN: "7d"`

Tokens expire after 7 days. This limits damage if a token is stolen. The user will need to log in again after expiry. For more sensitive apps, you might use shorter expiry (1h) with refresh tokens.

### Auth Middleware (`protect`)

#### The Bearer token pattern

```
Authorization: Bearer eyJhbGciOiJIU...
```

This is an HTTP standard (RFC 6750). The `Authorization` header with `Bearer` prefix is how clients send tokens. The middleware:
1. Checks if the header exists and starts with "Bearer".
2. Extracts the token (everything after "Bearer ").
3. Verifies the signature and checks expiry with `jwt.verify()`.
4. Looks up the user to confirm they still exist (they might have been deleted after the token was issued).
5. Sets `req.user = { id: user._id }` so controllers know who is making the request.

#### `router.use(protect)` in task routes

Instead of adding `protect` to every individual route, we call `router.use(protect)` at the top of the task routes file. This applies the middleware to **all** routes in that router — a cleaner approach than repeating it 5 times.

### Task Ownership

#### How tasks are scoped to users

Every task now has a `user` field:
```js
user: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",
  required: true,
}
```

This is a **reference** (foreign key). It stores the user's `_id`.

Every query in the task controller now includes `user: req.user.id`:
- `Task.find({ user: req.user.id })` — Only fetch this user's tasks.
- `Task.findOne({ _id: req.params.id, user: req.user.id })` — Can only read/update/delete your own tasks.

This means User A cannot see, edit, or delete User B's tasks, even if they know the task ID.

### Auth API Endpoints

| Method | URL | Auth Required | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | No | Create a new user account |
| POST | `/api/auth/login` | No | Authenticate and get a token |
| GET | `/api/auth/me` | Yes | Get current user's profile |

### Security Decisions

- **Passwords are never returned** in any response (`select: false`).
- **Login doesn't reveal** whether the email exists — it says "Invalid email or password" for both wrong email and wrong password. This prevents user enumeration.
- **Duplicate check** returns 409 (Conflict), not 400 — semantically correct.
- **Token-expired and invalid-token** errors are caught specifically and return 401.

### Updated Project Structure

```
src/
├── config/
│   └── db.js
├── controllers/
│   ├── authController.js           # Register, login, getMe
│   └── taskController.js           # CRUD (now scoped to user)
├── middlewares/
│   ├── auth.js                     # JWT verification
│   ├── errorHandler.js
│   ├── logger.js
│   └── validate.js
├── models/
│   ├── task.js                     # Now has user reference field
│   └── user.js                     # User schema with password hashing
├── routes/
│   ├── authRoutes.js               # Auth endpoints
│   └── taskRoutes.js               # Protected with router.use(protect)
├── validations/
│   ├── authValidation.js           # Register + login schemas
│   └── taskValidation.js
└── server.js
```

---

## Phase 6: Search and Filtering

### What Changed

Only one file was modified: `src/controllers/taskController.js`. The `getTasks` function now handles three query parameters for filtering and searching.

### Search (`?search=meeting`)

```js
if (req.query.search) {
  const searchRegex = new RegExp(req.query.search, "i");
  filter.$or = [{ title: searchRegex }, { description: searchRegex }];
}
```

`new RegExp(req.query.search, "i")` creates a case-insensitive regular expression from the search term. The `"i"` flag means "meeting", "Meeting", and "MEETING" all match.

`$or` is a MongoDB operator that matches documents where **at least one** condition is true. Here, a task matches if the search term appears in either the title or the description.

This maps to MongoDB's `$regex` behavior. The query MongoDB receives looks like:
```json
{ "title": { "$regex": "meeting", "$options": "i" } }
```

### Status Filter (`?status=Completed`)

```js
if (req.query.status) {
  if (!VALID_STATUSES.includes(req.query.status)) {
    // throw 400 error
  }
  filter.status = req.query.status;
}
```

The status filter is an exact match — not a regex. The key addition in Phase 6 is **validation**: if someone sends `?status=Done`, they get a 400 error listing the valid options instead of silently returning zero results. Without this check, the user might think they have no tasks when really they just misspelled the status.

### Combined Queries

All query parameters work together because they all add conditions to the same `filter` object:

```
?search=meeting&status=In+Progress&page=1&limit=5&sortBy=createdAt&sortOrder=desc
```

This builds a filter like:
```js
{
  user: "648abc...",
  status: "In Progress",
  $or: [
    { title: /meeting/i },
    { description: /meeting/i }
  ]
}
```

MongoDB applies all conditions with AND logic — a task must belong to the user, AND have "In Progress" status, AND contain "meeting" in title or description.

### Query Parameter Reference

| Parameter | Example | What It Does |
|---|---|---|
| `search` | `?search=meeting` | Searches title and description (case-insensitive) |
| `status` | `?status=Completed` | Exact match filter. Must be Pending, In Progress, or Completed |
| `page` | `?page=2` | Page number (default: 1) |
| `limit` | `?limit=5` | Items per page (default: 10, max: 100) |
| `sortBy` | `?sortBy=title` | Sort field. Allowed: createdAt, updatedAt, status, title |
| `sortOrder` | `?sortOrder=asc` | Sort direction. `asc` or `desc` (default: desc) |

---

## Getting Started

### Prerequisites
- Node.js (v18 or higher)
- npm
- MongoDB (local installation or MongoDB Atlas account)

### Installation

```bash
cd todo-app/backend
npm install
```

### Configuration

Copy the example environment file and fill in your values:

```bash
cp .env.example .env
```

### Running the Server

```bash
# Development (auto-restart on changes)
npm run dev

# Production
npm start
```

### Verify It's Working

```bash
curl http://localhost:5000/ping
```

Expected response:
```json
{
  "success": true,
  "message": "pong",
  "timestamp": "2026-02-11T04:34:20.290Z",
  "uptime": 7.67
}
```
