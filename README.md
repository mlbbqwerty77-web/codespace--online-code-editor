# CodeSpace

CodeSpace is a browser-based playground for experimenting with HTML, CSS, and JavaScript. It combines a Monaco editor, a live preview, and a console in one workspace. A React client and Express API also provide account and project endpoints backed by MongoDB.

## Features

- Edit HTML, CSS, and JavaScript in separate Monaco tabs and see the preview update as you type.
- Run code manually with the Run button or `Ctrl+Enter` / `Cmd+Enter`, inspect console output and errors, and switch between desktop, tablet, and mobile preview sizes.
- Keep a draft in browser local storage and download the current code as a ZIP containing HTML, CSS, and JavaScript files.
- Register and sign in with an HTTP-only cookie; browse public projects and search the dashboard.
- Use the API to create and manage projects, control their visibility, duplicate or fork projects, and like public projects.

The playground's Save button saves the code locally, not to an account. The project API supports more operations than the current interface exposes; in particular, creating or editing a project in the playground does not currently save it to MongoDB. A share button copies the current URL, so a local draft is not included in the link.

## Screenshots

Screenshots have not been added yet. Suggested views to capture are the landing page, the playground with its editor and preview, and the project dashboard. Add image files to the repository and link them here when they are available.

## Tech stack

- **Client:** React, TypeScript, Vite, Monaco Editor, Axios, and JSZip
- **Server:** Node.js, Express, TypeScript, Zod, and JWT authentication
- **Database:** MongoDB with Mongoose
- **Tooling:** npm workspaces, Vitest, and oxlint

## Getting started

### Prerequisites

- Node.js and npm (a recent Node.js release compatible with Vite is recommended)
- A running MongoDB instance, local or remote

### Install and run

From the repository root:

```bash
npm install
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Edit the environment files as needed. Vite loads `client/.env` automatically. The server does not load `server/.env` itself, so export its variables before starting the app. For example, in a POSIX shell:

```bash
set -a
source server/.env
set +a
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The API defaults to [http://localhost:5000](http://localhost:5000); its health endpoint is `/api/health`. The server starts listening after it connects to MongoDB.

### Environment variables

| Variable | Where | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | Server | `5000` | API port |
| `MONGODB_URI` | Server | `mongodb://localhost:27017/codespace` | MongoDB connection string |
| `JWT_SECRET` | Server | `development-secret` | Signs authentication tokens; set a secure secret outside development |
| `CLIENT_URL` | Server | `http://localhost:5173` | Allowed CORS origin |
| `NODE_ENV` | Server | unset | Set to `production` for secure, cross-site authentication cookies |
| `VITE_API_URL` | Client | `http://localhost:5000/api` | Base URL used by the client for API requests |

## Commands

Run these from the repository root:

| Command | Description |
| --- | --- |
| `npm run dev` | Start the API and Vite development server together |
| `npm run build` | Build the server and client |
| `npm test` | Run the server test suite |
| `npm run lint` | Lint the client |

Individual workspace commands are also available, for example `npm run dev -w client` and `npm run dev -w server`.

## Project structure

```text
client/              React application and Vite configuration
  src/App.tsx        Routes, playground, dashboard, and API client
server/              Express API
  src/app.ts         Middleware and API routes
  src/models.ts      Mongoose models
  src/server.ts      Database connection and server startup
  src/app.test.ts    API tests
```

## API overview

All routes are prefixed with `/api`. Authentication uses a cookie issued by the registration and login endpoints; protected routes require that cookie.

| Area | Routes |
| --- | --- |
| Health | `GET /health` |
| Authentication | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Profile | `GET /users/me`, `PATCH /users/me`, `PATCH /users/me/preferences` |
| Projects | `GET` and `POST /projects`; `GET`, `PATCH`, and `DELETE /projects/:id` |
| Copies and likes | `POST /projects/:id/duplicate`, `POST /projects/:id/fork`, `POST` and `DELETE /projects/:id/like` |
| Discovery | `GET /public/projects`, `GET /public/projects/:slug`, `POST /public/projects/:slug/view` |

Project routes enforce ownership where appropriate; public discovery only returns public projects. List endpoints support pagination and search, and public discovery also supports tag and sort parameters.

## Preview and security

The client combines the three code fields into a document rendered in an iframe sandboxed with `allow-scripts`. A content security policy restricts external resources, and console messages and errors are sent to the parent window via `postMessage`. The parent checks that messages come from the active iframe. Browser sandboxing does not prevent resource-intensive or infinite JavaScript loops from affecting responsiveness.
