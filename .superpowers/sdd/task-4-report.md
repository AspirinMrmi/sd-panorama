# Task 4 Report: Template and Project Creation Services

Date: 2026-07-22
Branch: `feat/sd-project-management-mvp`
Commit: `3a99b9f feat: add templates and project creation`

## Status

Implemented and committed validated template/project schemas, supervisor-guarded template mutations, transaction-backed project creation, the authenticated server action, and the new-project dialog.

No Docker or PostgreSQL instance was available. Production code uses the generated Prisma client and callback transactions, while focused tests use a rollback-capable in-memory transaction fake and module seams. Live database behavior is not claimed.

## Local Next.js Guidance

Read the installed Next.js 16.2.11 documentation before implementing the action:

```text
web/node_modules/next/dist/docs/01-app/02-guides/server-actions.md
web/node_modules/next/dist/docs/01-app/02-guides/forms.md
```

The action authenticates and validates at its own server boundary, calls `revalidatePath("/projects")`, and returns only `{ ok, projectId }` or `{ ok, message }`.

## TDD Evidence

### Project/template services RED

Created the service test before either service module existed:

```text
$ cd web && npm test -- src/features/projects/server/project-service.test.ts
Exit: 1

FAIL src/features/projects/server/project-service.test.ts
Error: Failed to resolve import "./project-service"
Test Files 1 failed (1)
```

### Project/template services GREEN

After implementing schemas and services:

```text
$ cd web && npm test -- src/features/projects/server/project-service.test.ts
Exit: 0
Test Files 1 passed (1)
Tests 8 passed (8)
```

Observable coverage includes copied node names/statuses/order, template snapshot isolation, cross-team template rejection, duplicate codes, blank projects, normalized template nodes, supervisor authorization before database access, and cross-team update/delete rejection.

### Server action RED

```text
$ cd web && npm test -- src/features/projects/actions.test.ts
Exit: 1

FAIL src/features/projects/actions.test.ts
Error: Failed to resolve import "./actions"
Test Files 1 failed (1)
```

### New-project dialog RED

```text
$ cd web && npm test -- src/features/projects/components/new-project-dialog.test.tsx
Exit: 1

FAIL src/features/projects/components/new-project-dialog.test.tsx
Error: Failed to resolve import "./new-project-dialog"
Test Files 1 failed (1)
```

### Action/dialog GREEN

```text
$ cd web && npm test -- src/features/projects/actions.test.ts src/features/projects/components/new-project-dialog.test.tsx
Exit: 0
Test Files 2 passed (2)
Tests 6 passed (6)
```

Coverage includes auth-first action execution, normalized service input, path revalidation, duplicate-code messaging, local inline validation without invoking the action, exact submitted `FormData`, blank-template availability, dialog close, and `/projects?open=<id>` navigation.

## Implementation

- `createProjectSchema` implements the exact requested project constraints and nullable CUID template ID.
- Template schemas require a name and 1-20 trimmed node names of 1-80 characters.
- All template mutations call `assertSupervisor(actor)` before importing or accessing the database.
- Template create/update/delete operations use Prisma callback transactions and team-scoped lookup for existing templates.
- Project creation uses one Prisma callback transaction for the team-scoped template read, duplicate check, project insert, and nested node copies.
- Copied nodes use fresh sort values of `100`, `200`, and so on; only the first is `IN_PROGRESS`.
- Blank projects write no nodes and keep `sourceTemplateId` null.
- The team/code unique constraint remains the concurrency authority; Prisma `P2002` is mapped to `PROJECT_CODE_EXISTS` after the in-transaction pre-check.
- The dialog includes all requested fields and the `不使用模板，从空白开始` option.

## Files

```text
web/src/features/projects/actions.test.ts
web/src/features/projects/actions.ts
web/src/features/projects/components/new-project-dialog.test.tsx
web/src/features/projects/components/new-project-dialog.tsx
web/src/features/projects/schemas.ts
web/src/features/projects/server/project-service.test.ts
web/src/features/projects/server/project-service.ts
web/src/features/templates/schemas.ts
web/src/features/templates/server/template-service.ts
```

## Final Verification

Focused Task 4 tests:

```text
$ cd web && npm test -- src/features/projects/server/project-service.test.ts src/features/projects/components/new-project-dialog.test.tsx src/features/projects/actions.test.ts
Exit: 0
Test Files 3 passed (3)
Tests 14 passed (14)
```

Full suite and static checks:

```text
$ cd web && npm test
Exit: 0
Test Files 12 passed (12)
Tests 40 passed (40)

$ cd web && npm run typecheck
Exit: 0

$ cd web && npm run lint
Exit: 0
```

The first typecheck run identified unsupported generic arguments on Vitest's `toMatchObject` matcher in the new service test. Removing those test-only generic arguments produced the clean final run above; production code had no reported type errors.

Next.js production build:

```text
$ cd web && AUTH_SECRET=task-4-build-verification-secret-32chars npm run build
Exit: 0
Compiled successfully
TypeScript completed
5 static pages generated
```

Staged patch validation:

```text
$ git diff --cached --check
Exit: 0
```

## Self-Review

- Rechecked all Task 4 interfaces and required fields against the brief.
- Confirmed the service reads a selected template only with both `id` and `actor.teamId`.
- Confirmed project nodes are independent rows and template updates cannot rewrite existing project nodes.
- Confirmed duplicate pre-check and insert occur in the same transaction, with unique-constraint error mapping for races.
- Confirmed template role guards execute before the lazy Prisma import and before `$transaction`.
- Confirmed client validation prevents invalid empty submissions from invoking the server action.
- Confirmed success closes the dialog and URL-encodes the project ID in the drawer-opening query.
- Confirmed the commit contains only Task 4 implementation and tests.
- No unresolved code defects found in the reviewed diff.

## Concerns

1. PostgreSQL transaction execution, nested Prisma writes, database-generated IDs/defaults, `P2002` metadata, and rollback behavior were not exercised against a live database because no database runtime is available.
2. The in-memory fake mirrors the service queries and rolls state back when a transaction callback throws, but it cannot prove PostgreSQL isolation or Prisma adapter behavior.
3. The current app has no `/projects` page yet, so the standalone dialog component is covered by component tests and production compilation but is not mounted in a live route by this task.

## Review Follow-up: Insert-Time Duplicate Race

Date: 2026-07-22

### Fix and TDD Evidence

Added `maps an insert-time unique constraint race to a duplicate project code` to `web/src/features/projects/server/project-service.test.ts` before changing any production code. It configures the existing `transaction.project.create` fake to reject once with the Prisma-like value `{ code: "P2002" }`.

The test observes the complete race path: `findUnique` is called with the team/code lookup and returns the empty in-memory state, `project.create` is then called once and throws, `createProject` exposes `PROJECT_CODE_EXISTS`, and the project state remains empty. The rollback-capable `$transaction` fake is unchanged, including its snapshot restoration on callback errors. Production mapping is also unchanged: `web/src/features/projects/server/project-service.ts:79-84` catches the transaction error and converts `P2002` to `ProjectServiceError("PROJECT_CODE_EXISTS")`.

This follow-up is a test-coverage fix. The first test-first execution was GREEN because the prior Task 4 production implementation already contained the mapping; no artificial RED failure or redundant production edit was introduced.

```text
$ cd web && npm test -- src/features/projects/server/project-service.test.ts
Exit: 0
Test Files 1 passed (1)
Tests 9 passed (9)
```

Focused Task 4 regression run:

```text
$ cd web && npm test -- src/features/projects/server/project-service.test.ts src/features/projects/components/new-project-dialog.test.tsx src/features/projects/actions.test.ts
Exit: 0
Test Files 3 passed (3)
Tests 15 passed (15)
```

Full verification after the test addition:

```text
$ cd web && npm test
Exit: 0
Test Files 12 passed (12)
Tests 41 passed (41)

$ cd web && npm run typecheck
Exit: 0

$ cd web && npm run lint
Exit: 0
```

### CSS Review Rebuttal

No shared radius-token change was made. Under the installed Tailwind v4 setup (`web/package.json` uses `tailwindcss: ^4`), `web/src/app/globals.css:45` sets `--radius-xl: var(--radius)` and `web/src/app/globals.css:48` sets `--radius-4xl: var(--radius)`. The shared source token is `--radius: 0.5rem` at `web/src/app/globals.css:75`, so both utilities resolve to 8px, not 12px. Adding overrides would duplicate the existing cap.
