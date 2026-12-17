# Employee-Task-Management-Monitoring-and-Performance-Tracking-System-

## Documentation

- [Engineering Planning Package](./docs/engineering-planning-package.md) — SRS, business rules, architecture, database design, RBAC, API, testing, deployment and roadmap (Engineering Blueprint v1.0, 17 December 2026).
- [PostgreSQL Database Blueprint](./docs/database-blueprint.md) — Database Design v1.0: entity relationship model, table definitions, enums, constraints, indexes and Drizzle ORM structure.

## Workspace

npm workspaces monorepo with two packages:

- `backend/` — Node.js + Express 5 + TypeScript API (Drizzle ORM configured, module folders scaffolded).
- `frontend/` — React + TypeScript + Vite app with Tailwind CSS, React Router, TanStack Query, React Hook Form and Zod installed.

### Scripts

Run from the repository root:

| Command | Purpose |
| ------- | ------- |
| `npm run dev` | Start backend and frontend dev servers together |
| `npm run dev:backend` | Start the API only (`http://localhost:4000`) |
| `npm run dev:frontend` | Start the Vite app only (`http://localhost:5173`) |
| `npm run build` | Build backend and frontend |
| `npm run typecheck` | Type-check both packages |
| `npm test` | Run backend tests |
