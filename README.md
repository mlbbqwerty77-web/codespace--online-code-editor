# CodeSpace

A full-stack browser code playground for HTML, CSS, and JavaScript.

## Features

- Monaco-based editor with live sandboxed preview and viewport modes
- Console capture, local draft persistence, ZIP export, and responsive IDE UI
- HTTP-only cookie authentication and protected project APIs
- Project CRUD, public discovery, forking, likes, and private project enforcement
- MongoDB/Mongoose models and Zod validation

## Run locally

```bash
npm install
cp server/.env.example server/.env
cp client/.env.example client/.env
npm run dev
```

Use MongoDB locally or set `MONGODB_URI` in `server/.env`. The API runs on port 5000 and the client on port 5173.

```bash
npm run build
npm run test
npm run lint
```

## Architecture

The React frontend communicates with the Express API through `/api`. Project code is combined locally and rendered in a sandboxed iframe with `allow-scripts` only. Console and error messages are returned to the parent through `postMessage`; only messages originating from the active iframe are accepted. MongoDB stores users, projects, and likes.

MongoDB is required for authenticated and project endpoints. This implementation documents iframe resource-loop limitations: unbounded browser JavaScript can still affect page responsiveness.
