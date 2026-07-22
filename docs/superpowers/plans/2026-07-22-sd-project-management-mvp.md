# SD Project Management MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a desktop web application where SD members see and update the complete node timeline of every owned active project, while supervisors see the same timelines grouped by team member.

**Architecture:** Use a feature-oriented modular monolith in `web/`: Next.js handles UI, authentication, server actions, and application services; Prisma persists data in PostgreSQL. Pure domain functions own state transitions and exception calculations, while transactional services enforce authorization, optimistic concurrency, automatic progression, and audit logging.

**Tech Stack:** Node.js 24 LTS, Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Lucide React, Auth.js, PostgreSQL, Prisma ORM, Vitest, Testing Library, Playwright, Docker Compose.

## Global Constraints

- The MVP is desktop-only and targets browser widths of `1280px` and above.
- The UI uses Tailwind CSS, restrained neutral colors, semantic status colors, light borders, and radii no larger than `8px`.
- The only node statuses are `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, and `COMPLETED`.
- Members can read and modify only owned projects; supervisors can read and modify every project in their team.
- Only supervisors can modify shared node templates.
- The team timezone is `Asia/Shanghai`.
- Node completion, automatic progression, project version update, and audit creation are atomic.
- Multiple nodes may be `IN_PROGRESS` at the same time.
- Project completion always requires explicit confirmation.
- The completion celebration respects `prefers-reduced-motion`.
- The MVP contains no Excel import or export, PPT generation, external notifications, CRM integration, node dependency graph, or complete mobile workflow.
- All product copy is Simplified Chinese.
- Tests use observable behavior; no catch-and-count smoke tests.

---

## Planned File Structure

```text
.
├── docker-compose.yml
├── docs/superpowers/
└── web/
    ├── Dockerfile
    ├── package.json
    ├── playwright.config.ts
    ├── prisma.config.ts
    ├── prisma/
    │   ├── schema.prisma
    │   └── seed.ts
    ├── src/
    │   ├── app/
    │   │   ├── (auth)/login/page.tsx
    │   │   ├── (workspace)/layout.tsx
    │   │   ├── (workspace)/projects/page.tsx
    │   │   ├── (workspace)/team-projects/page.tsx
    │   │   ├── (workspace)/completed/page.tsx
    │   │   ├── (workspace)/templates/page.tsx
    │   │   ├── (workspace)/team/page.tsx
    │   │   └── api/auth/[...nextauth]/route.ts
    │   ├── components/ui/
    │   ├── features/
    │   │   ├── auth/
    │   │   ├── projects/
    │   │   ├── timeline/
    │   │   ├── templates/
    │   │   ├── team/
    │   │   └── audit/
    │   ├── generated/prisma/
    │   ├── lib/
    │   └── test/
    └── e2e/
```

Each feature owns its schemas, domain logic, server services, actions, components, and tests. Shared database, authentication, date, and error utilities live in `src/lib`.

---

### Task 1: Application Foundation and Test Harness

**Files:**
- Create: `web/package.json`
- Create: `web/src/app/layout.tsx`
- Create: `web/src/app/page.tsx`
- Create: `web/src/app/globals.css`
- Create: `web/src/lib/cn.ts`
- Create: `web/vitest.config.ts`
- Create: `web/src/test/setup.ts`
- Create: `web/src/app/page.test.tsx`
- Create: `web/.env.example`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: approved design at `docs/superpowers/specs/2026-07-22-sd-project-management-design.md`.
- Produces: a runnable Next.js application, `cn(...inputs: ClassValue[]): string`, and working unit-test commands for all later tasks.

- [ ] **Step 1: Scaffold the application and install dependencies**

Run:

```bash
npx create-next-app@latest web --typescript --eslint --tailwind --app --src-dir --import-alias '@/*' --use-npm
cd web
npm install next-auth bcryptjs zod @prisma/client @prisma/adapter-pg pg lucide-react class-variance-authority clsx tailwind-merge date-fns @date-fns/tz canvas-confetti sonner @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
npm install -D prisma tsx @types/pg @types/canvas-confetti vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event @playwright/test
npx shadcn@latest init --base radix
npx shadcn@latest add button select sheet dialog input label popover calendar dropdown-menu tooltip skeleton badge separator table alert-dialog sonner
```

Expected: `web/package.json`, `web/src/app`, Tailwind, ESLint, and shadcn/ui components exist; installation exits `0`.

- [ ] **Step 2: Add the failing application-shell test**

Create `web/src/app/page.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import Home from "./page";

describe("Home", () => {
  it("identifies the SD project workspace", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: "SD 项目工作台" })).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Configure Vitest and verify the test fails**

Create `web/vitest.config.ts`:

```ts
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test/setup.ts"] },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
```

Create `web/src/test/setup.ts`:

```ts
import "@testing-library/jest-dom/vitest";
```

Add scripts to `web/package.json`:

```json
{
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "typecheck": "tsc --noEmit"
  }
}
```

Add test globals to `web/tsconfig.json` without removing the scaffolded options:

```json
{
  "compilerOptions": {
    "types": ["vitest/globals", "@testing-library/jest-dom"]
  }
}
```

Run: `cd web && npm test -- src/app/page.test.tsx`  
Expected: FAIL because the scaffolded home page does not contain `SD 项目工作台`.

- [ ] **Step 4: Implement the minimal shell and shared class helper**

Create `web/src/lib/cn.ts`:

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

Replace `web/src/app/page.tsx` with:

```tsx
export default function Home() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 text-slate-950">
      <h1 className="text-2xl font-semibold">SD 项目工作台</h1>
    </main>
  );
}
```

Set `web/.env.example`:

```dotenv
DATABASE_URL=postgresql://sd_user:sd_password@localhost:5432/sd_projects
AUTH_SECRET=replace-with-at-least-32-random-characters
APP_TIMEZONE=Asia/Shanghai
```

Append to `.gitignore`:

```gitignore
web/.next/
web/node_modules/
web/.env
web/playwright-report/
web/test-results/
web/src/generated/prisma/
```

- [ ] **Step 5: Verify the foundation**

Run:

```bash
cd web
npm test -- src/app/page.test.tsx
npm run typecheck
npm run lint
```

Expected: all commands exit `0`; one unit test passes.

- [ ] **Step 6: Commit**

```bash
git add .gitignore web
git commit -m "chore: scaffold SD project workspace"
```

---

### Task 2: Database Schema, Seed Data, and Domain Rules

**Files:**
- Create: `web/prisma/schema.prisma`
- Create: `web/prisma.config.ts`
- Create: `web/prisma/seed.ts`
- Create: `web/src/lib/db.ts`
- Create: `web/src/features/timeline/domain/types.ts`
- Create: `web/src/features/timeline/domain/transition-node.ts`
- Test: `web/src/features/timeline/domain/transition-node.test.ts`

**Interfaces:**
- Consumes: `DATABASE_URL`, Prisma 7 driver-adapter setup.
- Produces: Prisma models `Team`, `User`, `Project`, `ProjectNode`, `NodeTemplate`, `TemplateNode`, `AuditEvent`; `transitionNode(input): TransitionResult`.

- [ ] **Step 1: Write failing state-transition tests**

Create `web/src/features/timeline/domain/transition-node.test.ts`:

```ts
import { transitionNode } from "./transition-node";
import type { TimelineNode } from "./types";

const now = new Date("2026-07-22T02:00:00.000Z");
const nodes: TimelineNode[] = [
  { id: "n1", order: 100, status: "IN_PROGRESS", actualCompletedAt: null },
  { id: "n2", order: 200, status: "NOT_STARTED", actualCompletedAt: null },
  { id: "n3", order: 300, status: "NOT_STARTED", actualCompletedAt: null },
];

describe("transitionNode", () => {
  it("completes a node and advances the next node atomically", () => {
    const result = transitionNode({ nodes, nodeId: "n1", nextStatus: "COMPLETED", now });
    expect(result.nodes.map(({ status }) => status)).toEqual(["COMPLETED", "IN_PROGRESS", "NOT_STARTED"]);
    expect(result.nodes[0].actualCompletedAt).toEqual(now);
    expect(result.shouldPromptProjectCompletion).toBe(false);
  });

  it("does not advance when a later node is already in progress", () => {
    const input = nodes.map((node) => node.id === "n3" ? { ...node, status: "IN_PROGRESS" as const } : node);
    const result = transitionNode({ nodes: input, nodeId: "n1", nextStatus: "COMPLETED", now });
    expect(result.nodes[1].status).toBe("NOT_STARTED");
  });

  it("clears actual completion time when completion is reverted", () => {
    const input = [{ ...nodes[0], status: "COMPLETED" as const, actualCompletedAt: now }];
    const result = transitionNode({ nodes: input, nodeId: "n1", nextStatus: "IN_PROGRESS", now });
    expect(result.nodes[0].actualCompletedAt).toBeNull();
  });

  it("prompts for project completion when every node is complete", () => {
    const input = nodes.slice(0, 1);
    const result = transitionNode({ nodes: input, nodeId: "n1", nextStatus: "COMPLETED", now });
    expect(result.shouldPromptProjectCompletion).toBe(true);
  });
});
```

- [ ] **Step 2: Run the domain test to verify it fails**

Run: `cd web && npm test -- src/features/timeline/domain/transition-node.test.ts`  
Expected: FAIL because `transition-node.ts` and `types.ts` do not exist.

- [ ] **Step 3: Implement the pure transition domain**

Create `web/src/features/timeline/domain/types.ts`:

```ts
export type NodeStatus = "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";

export type TimelineNode = {
  id: string;
  order: number;
  status: NodeStatus;
  actualCompletedAt: Date | null;
};

export type TransitionResult = {
  nodes: TimelineNode[];
  changedNodeIds: string[];
  shouldPromptProjectCompletion: boolean;
};
```

Create `web/src/features/timeline/domain/transition-node.ts`:

```ts
import type { NodeStatus, TimelineNode, TransitionResult } from "./types";

type Input = { nodes: TimelineNode[]; nodeId: string; nextStatus: NodeStatus; now: Date };

export function transitionNode({ nodes, nodeId, nextStatus, now }: Input): TransitionResult {
  const ordered = [...nodes].sort((a, b) => a.order - b.order);
  const targetIndex = ordered.findIndex((node) => node.id === nodeId);
  if (targetIndex < 0) throw new Error("NODE_NOT_FOUND");

  const next = ordered.map((node) => ({ ...node }));
  next[targetIndex].status = nextStatus;
  next[targetIndex].actualCompletedAt = nextStatus === "COMPLETED" ? now : null;
  const changedNodeIds = [nodeId];

  const hasLaterInProgress = next.slice(targetIndex + 1).some((node) => node.status === "IN_PROGRESS");
  if (nextStatus === "COMPLETED" && !hasLaterInProgress) {
    const candidate = next.slice(targetIndex + 1).find((node) => node.status === "NOT_STARTED");
    if (candidate) {
      candidate.status = "IN_PROGRESS";
      changedNodeIds.push(candidate.id);
    }
  }

  return {
    nodes: next,
    changedNodeIds,
    shouldPromptProjectCompletion: next.every((node) => node.status === "COMPLETED"),
  };
}
```

- [ ] **Step 4: Define the complete Prisma schema and database client**

Create enums and models in `web/prisma/schema.prisma` with these exact names and fields:

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db { provider = "postgresql" }

enum Role { MEMBER SUPERVISOR ADMIN }
enum ProjectStatus { ACTIVE COMPLETED }
enum NodeStatus { NOT_STARTED IN_PROGRESS BLOCKED COMPLETED }

model Team {
  id        String         @id @default(cuid())
  name      String
  timezone  String         @default("Asia/Shanghai")
  users     User[]
  projects  Project[]
  templates NodeTemplate[]
  createdAt DateTime       @default(now())
  updatedAt DateTime       @updatedAt
}

model User {
  id                String        @id @default(cuid())
  name              String
  login             String        @unique
  passwordHash      String
  role              Role          @default(MEMBER)
  active            Boolean       @default(true)
  teamId            String
  team              Team          @relation(fields: [teamId], references: [id])
  ownedProjects     Project[]      @relation("ProjectOwner")
  responsibleNodes  ProjectNode[]  @relation("NodeResponsibleUser")
  auditEvents       AuditEvent[]
  createdAt         DateTime       @default(now())
  updatedAt         DateTime       @updatedAt
}

model Project {
  id               String        @id @default(cuid())
  code             String
  name             String
  customer         String
  description      String?
  status           ProjectStatus @default(ACTIVE)
  version          Int           @default(1)
  ownerId          String
  owner            User          @relation("ProjectOwner", fields: [ownerId], references: [id])
  teamId           String
  team             Team          @relation(fields: [teamId], references: [id])
  sourceTemplateId String?
  sourceTemplate   NodeTemplate? @relation(fields: [sourceTemplateId], references: [id], onDelete: SetNull)
  nodes             ProjectNode[]
  auditEvents       AuditEvent[]
  completedAt      DateTime?
  createdAt        DateTime      @default(now())
  updatedAt        DateTime      @updatedAt
  @@unique([teamId, code])
  @@index([ownerId, status])
}

model ProjectNode {
  id                   String      @id @default(cuid())
  projectId            String
  project              Project     @relation(fields: [projectId], references: [id], onDelete: Cascade)
  name                 String
  sortOrder            Int
  status               NodeStatus  @default(NOT_STARTED)
  responsibleUserId    String?
  responsibleUser      User?       @relation("NodeResponsibleUser", fields: [responsibleUserId], references: [id], onDelete: SetNull)
  responsibleParty     String?
  requiresSdFollowUp   Boolean     @default(false)
  contextOnly          Boolean     @default(false)
  plannedCompletedAt   DateTime?
  actualCompletedAt    DateTime?
  auditEvents          AuditEvent[]
  createdAt            DateTime    @default(now())
  updatedAt            DateTime    @updatedAt
  @@unique([projectId, sortOrder])
  @@index([projectId, status])
}

model NodeTemplate {
  id        String         @id @default(cuid())
  name      String
  teamId    String
  team      Team           @relation(fields: [teamId], references: [id])
  nodes     TemplateNode[]
  projects  Project[]
  createdAt DateTime       @default(now())
  updatedAt DateTime       @updatedAt
  @@unique([teamId, name])
}

model TemplateNode {
  id         String       @id @default(cuid())
  templateId String
  template   NodeTemplate @relation(fields: [templateId], references: [id], onDelete: Cascade)
  name       String
  sortOrder  Int
  @@unique([templateId, sortOrder])
}

model AuditEvent {
  id            String       @id @default(cuid())
  actorId       String
  actor         User         @relation(fields: [actorId], references: [id])
  projectId     String
  project       Project      @relation(fields: [projectId], references: [id], onDelete: Cascade)
  projectNodeId String?
  projectNode   ProjectNode? @relation(fields: [projectNodeId], references: [id], onDelete: SetNull)
  action        String
  beforeValue   Json?
  afterValue    Json?
  createdAt     DateTime     @default(now())
  @@index([projectId, createdAt])
}
```

Create `web/prisma.config.ts` and `web/src/lib/db.ts` using the Prisma 7 `PrismaPg` adapter and a single global development instance.

After the schema and Prisma config exist, add this script to `web/package.json`:

```json
{
  "scripts": {
    "postinstall": "prisma generate"
  }
}
```

- [ ] **Step 5: Start PostgreSQL, migrate, and seed deterministic accounts**

Create `docker-compose.yml` with a `postgres:17-alpine` service named `db`, database `sd_projects`, user `sd_user`, password `sd_password`, health check `pg_isready`, and a named volume `postgres_data`.

Create `web/prisma/seed.ts` that upserts:

```ts
const seedUsers = [
  { name: "系统管理员", login: "admin", role: "ADMIN" },
  { name: "林悦", login: "supervisor", role: "SUPERVISOR" },
  { name: "王明", login: "member", role: "MEMBER" },
] as const;
```

Hash development password `ChangeMe123!` with `bcryptjs`; create one team named `百奥赛图 SD 试用团队`.

Run:

```bash
docker compose up -d db
cd web
test -f .env || cp .env.example .env
npx prisma migrate dev --name init
npx prisma generate
npx tsx prisma/seed.ts
npm test -- src/features/timeline/domain/transition-node.test.ts
```

Expected: migration and seed exit `0`; four domain tests pass.

- [ ] **Step 6: Commit**

```bash
git add docker-compose.yml web/prisma web/prisma.config.ts web/src/lib/db.ts web/src/features/timeline web/package.json web/package-lock.json .gitignore
git commit -m "feat: add project domain and database schema"
```

---

### Task 3: Authentication and Server-Side Authorization

**Files:**
- Create: `web/src/auth.ts`
- Create: `web/src/types/next-auth.d.ts`
- Create: `web/src/app/api/auth/[...nextauth]/route.ts`
- Create: `web/src/proxy.ts`
- Create: `web/src/features/auth/actions/sign-in.ts`
- Create: `web/src/app/(auth)/login/page.tsx`
- Create: `web/src/lib/authorization.ts`
- Modify: `web/src/app/page.tsx`
- Modify: `web/src/app/page.test.tsx`
- Test: `web/src/lib/authorization.test.ts`

**Interfaces:**
- Consumes: Prisma `User`, `bcryptjs`, Auth.js Credentials provider.
- Produces: session fields `user.id`, `user.role`, `user.teamId`; guards `requireUser()`, `assertProjectAccess()`, `assertSupervisor()`, `assertAdmin()`.

- [ ] **Step 1: Write failing authorization tests**

Create table-driven tests in `web/src/lib/authorization.test.ts`:

```ts
import { assertProjectAccess, AuthorizationError } from "./authorization";

describe("assertProjectAccess", () => {
  it("allows a member to access an owned project", () => {
    expect(() => assertProjectAccess(
      { id: "u1", role: "MEMBER", teamId: "t1" },
      { ownerId: "u1", teamId: "t1" },
    )).not.toThrow();
  });

  it("rejects a member reading a peer project", () => {
    expect(() => assertProjectAccess(
      { id: "u1", role: "MEMBER", teamId: "t1" },
      { ownerId: "u2", teamId: "t1" },
    )).toThrow(AuthorizationError);
  });

  it("allows a supervisor inside the same team", () => {
    expect(() => assertProjectAccess(
      { id: "s1", role: "SUPERVISOR", teamId: "t1" },
      { ownerId: "u2", teamId: "t1" },
    )).not.toThrow();
  });

  it("rejects cross-team access for every role", () => {
    expect(() => assertProjectAccess(
      { id: "s1", role: "SUPERVISOR", teamId: "t1" },
      { ownerId: "u2", teamId: "t2" },
    )).toThrow(AuthorizationError);
  });
});
```

- [ ] **Step 2: Verify failure, then implement authorization guards**

Run: `cd web && npm test -- src/lib/authorization.test.ts`  
Expected: FAIL because the module does not exist.

Implement `AuthorizationError` with code `FORBIDDEN`, then implement exact guards:

```ts
export type Actor = { id: string; role: "MEMBER" | "SUPERVISOR" | "ADMIN"; teamId: string };
export type ProjectOwnership = { ownerId: string; teamId: string };

export function assertProjectAccess(actor: Actor, project: ProjectOwnership) {
  if (actor.teamId !== project.teamId) throw new AuthorizationError();
  if (actor.role === "MEMBER" && actor.id !== project.ownerId) throw new AuthorizationError();
  if (actor.role === "ADMIN" && actor.id !== project.ownerId) throw new AuthorizationError();
}
```

`assertSupervisor` accepts only `SUPERVISOR`; `assertAdmin` accepts only `ADMIN`.

- [ ] **Step 3: Configure Auth.js credentials sessions**

In `web/src/auth.ts`, configure Credentials auth with Zod validation, Prisma login lookup, active-account check, and `bcrypt.compare`. Use JWT sessions and copy `id`, `role`, and `teamId` through `jwt` and `session` callbacks.

The credentials authorize function returns exactly:

```ts
return { id: user.id, name: user.name, role: user.role, teamId: user.teamId };
```

Export `{ handlers, auth, signIn, signOut }`. Add matching TypeScript augmentation in `web/src/types/next-auth.d.ts`.

- [ ] **Step 4: Protect workspace routes and build the login page**

Create `web/src/proxy.ts` that redirects unauthenticated workspace requests to `/login`. Implement a server action that calls `signIn("credentials", { login, password, redirectTo: "/projects" })` and maps credential failure to `账号或密码错误`.

The login page must expose labels `账号`, `密码`, button `登录`, and a non-enumerating error message.

Replace the temporary root page with an authentication-aware redirect:

```tsx
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export default async function Home() {
  const session = await auth();
  redirect(session ? "/projects" : "/login");
}
```

Update `page.test.tsx` to mock `auth` and `redirect`, call `await Home()`, and assert unauthenticated users redirect to `/login` while authenticated users redirect to `/projects`.

- [ ] **Step 5: Verify authentication and authorization**

Run:

```bash
cd web
npm test -- src/lib/authorization.test.ts
npm run typecheck
npm run lint
```

Expected: four authorization tests pass; typecheck and lint exit `0`.

- [ ] **Step 6: Commit**

```bash
git add web/src/auth.ts web/src/types web/src/app web/src/proxy.ts web/src/features/auth web/src/lib/authorization.ts web/src/lib/authorization.test.ts
git commit -m "feat: add authentication and project authorization"
```

---

### Task 4: Template and Project Creation Services

**Files:**
- Create: `web/src/features/templates/server/template-service.ts`
- Create: `web/src/features/templates/schemas.ts`
- Create: `web/src/features/projects/server/project-service.ts`
- Create: `web/src/features/projects/schemas.ts`
- Create: `web/src/features/projects/actions.ts`
- Create: `web/src/features/projects/components/new-project-dialog.tsx`
- Test: `web/src/features/projects/server/project-service.test.ts`
- Test: `web/src/features/projects/components/new-project-dialog.test.tsx`

**Interfaces:**
- Consumes: `Actor`, Prisma transaction client, `NodeTemplate` and `TemplateNode`.
- Produces: `createProject(actor, input): Promise<ProjectWithNodes>`, `createTemplate(actor, input)`, `updateTemplate(actor, input)`, `deleteTemplate(actor, id)`.

- [ ] **Step 1: Write the failing project-creation integration test**

Test these observable database results:

```ts
it("copies a template and starts only the first node", async () => {
  const project = await createProject(supervisor, {
    code: "BCT-26071",
    name: "抗体项目",
    customer: "启明生物",
    description: "",
    templateId,
  });

  expect(project.ownerId).toBe(supervisor.id);
  expect(project.nodes.map((node) => node.status)).toEqual([
    "IN_PROGRESS", "NOT_STARTED", "NOT_STARTED",
  ]);
  expect(project.nodes.map((node) => node.name)).toEqual(["需求确认", "方案评审", "报价确认"]);
});

it("keeps project nodes unchanged after its template changes", async () => {
  await updateTemplate(supervisor, { id: templateId, name: "标准流程", nodes: ["新节点"] });
  const stored = await prisma.project.findUniqueOrThrow({ where: { id: projectId }, include: { nodes: true } });
  expect(stored.nodes.map((node) => node.name)).toContain("需求确认");
});
```

- [ ] **Step 2: Verify the integration test fails**

Run: `cd web && npm test -- src/features/projects/server/project-service.test.ts`  
Expected: FAIL because project and template services do not exist.

- [ ] **Step 3: Define validated inputs**

In `projects/schemas.ts` define:

```ts
export const createProjectSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(120),
  customer: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(""),
  templateId: z.string().cuid().nullable(),
});
```

In `templates/schemas.ts`, require a name and one to twenty node names, each one to eighty characters.

- [ ] **Step 4: Implement template and project services**

`createProject` must:

1. Load the template only from `actor.teamId`.
2. Reject duplicate project codes in the team with `PROJECT_CODE_EXISTS`.
3. Copy template nodes in sort order using increments of `100`.
4. Set the first copied node to `IN_PROGRESS`, all later nodes to `NOT_STARTED`.
5. Allow a blank project with zero nodes; its first added node will become `IN_PROGRESS` in Task 7.

Use a single Prisma transaction and return the project with ordered nodes.

Template mutations call `assertSupervisor(actor)` before database access.

- [ ] **Step 5: Add server actions and verify services**

Create `createProjectAction(prevState, formData)` that calls `requireUser`, validates FormData, calls the service, revalidates `/projects`, and returns `{ ok: true, projectId }` or `{ ok: false, message }`.

Build `NewProjectDialog` with fields `项目编号`, `项目名称`, `客户`, `项目描述`, and `节点模板`. Template options include `不使用模板，从空白开始`. After success, close the dialog and navigate to `/projects?open=<projectId>` so the new project's detail drawer opens.

The component test submits invalid empty fields and asserts inline validation without calling the action, then submits valid data and asserts the exact FormData values.

Run:

```bash
cd web
npm test -- src/features/projects/server/project-service.test.ts src/features/projects/components/new-project-dialog.test.tsx
npm run typecheck
```

Expected: project creation and template isolation tests pass.

- [ ] **Step 6: Commit**

```bash
git add web/src/features/projects web/src/features/templates
git commit -m "feat: add templates and project creation"
```

---

### Task 5: Personal Project Timeline

**Files:**
- Create: `web/src/features/projects/server/project-queries.ts`
- Create: `web/src/features/timeline/components/project-timeline.tsx`
- Create: `web/src/features/timeline/components/project-row.tsx`
- Create: `web/src/features/timeline/components/timeline-node.tsx`
- Create: `web/src/features/timeline/components/status-icon.tsx`
- Create: `web/src/app/(workspace)/layout.tsx`
- Create: `web/src/app/(workspace)/projects/page.tsx`
- Create: `web/src/app/(workspace)/projects/loading.tsx`
- Test: `web/src/features/timeline/components/project-timeline.test.tsx`

**Interfaces:**
- Consumes: authenticated actor and ordered `ProjectTimelineView[]`.
- Produces: `listOwnedActiveProjects(actor)` and a sticky-column, horizontally scrollable timeline.

- [ ] **Step 1: Write the failing timeline component test**

```tsx
it("renders the complete node chain for every active project", () => {
  render(<ProjectTimeline projects={[projectA, projectB]} />);
  expect(screen.getByText("BCT-26071 抗体项目")).toBeInTheDocument();
  expect(screen.getByText("需求确认")).toBeInTheDocument();
  expect(screen.getByText("方案评审")).toBeInTheDocument();
  expect(screen.getByText("报价确认")).toBeInTheDocument();
  expect(screen.getByText("BCT-26065 小鼠模型")).toBeInTheDocument();
});

it("shows actual dates for completed nodes and planned dates otherwise", () => {
  render(<ProjectTimeline projects={[projectA]} />);
  expect(screen.getByText("实际 2026-07-08")).toBeInTheDocument();
  expect(screen.getByText("计划 2026-07-25")).toBeInTheDocument();
});
```

- [ ] **Step 2: Verify the component test fails**

Run: `cd web && npm test -- src/features/timeline/components/project-timeline.test.tsx`  
Expected: FAIL because timeline components do not exist.

- [ ] **Step 3: Implement the authorized timeline query**

Define `ProjectTimelineView` with project identity, owner, version, last update, and ordered node view data. `listOwnedActiveProjects(actor)` must query:

```ts
where: { teamId: actor.teamId, ownerId: actor.id, status: "ACTIVE" },
orderBy: { updatedAt: "desc" },
include: { owner: true, nodes: { orderBy: { sortOrder: "asc" }, include: { responsibleUser: true } } },
```

Never accept owner ID from the browser for the personal view.

- [ ] **Step 4: Build the workspace shell and timeline**

The workspace layout includes navigation `我的项目`, `团队项目`, `已完成项目`, `节点模板`, `团队管理`; hide role-ineligible links using the session role.

Implement the timeline with this stable layout contract:

```tsx
<div className="grid min-w-[1180px] grid-cols-[240px_minmax(960px,1fr)]">
  <aside className="sticky left-0 z-20 border-r bg-white">{/* project cells */}</aside>
  <section className="overflow-x-auto">{/* complete node tracks */}</section>
</div>
```

Each project row is `h-36`; each node slot is `w-40 shrink-0`; icon, status, name, and date may not change row height. Use Lucide `Check`, `LoaderCircle`, `CircleAlert`, and `Circle`. Apply `opacity-55` to context-only nodes. Apply a restrained blue ring and visible responsibility label to nodes where `requiresSdFollowUp` is true and `responsibleUserId !== actor.id`.

Place `NewProjectDialog` from Task 4 in the page toolbar as the `新建项目` command.

- [ ] **Step 5: Add loading and empty states**

`loading.tsx` renders four `h-36` skeleton rows. No-project state displays `还没有在行项目` and a `新建项目` command.

- [ ] **Step 6: Verify the personal timeline**

Run:

```bash
cd web
npm test -- src/features/timeline/components/project-timeline.test.tsx
npm run typecheck
npm run lint
```

Expected: timeline tests pass; typecheck and lint exit `0`.

- [ ] **Step 7: Commit**

```bash
git add web/src/app/'(workspace)' web/src/features/projects/server/project-queries.ts web/src/features/timeline/components
git commit -m "feat: add personal project timeline"
```

---

### Task 6: Inline Node Status, Date Editing, and Audit Transactions

**Files:**
- Create: `web/src/features/timeline/server/update-node.ts`
- Create: `web/src/features/timeline/actions.ts`
- Create: `web/src/features/timeline/components/node-status-select.tsx`
- Create: `web/src/features/timeline/components/node-date-picker.tsx`
- Create: `web/src/lib/application-error.ts`
- Test: `web/src/features/timeline/server/update-node.test.ts`
- Test: `web/src/features/timeline/components/node-status-select.test.tsx`

**Interfaces:**
- Consumes: `transitionNode`, project version, actor, node status/date input.
- Produces: `updateNode(actor, input): UpdateNodeResult`, server action `updateNodeAction(input)`, optimistic inline controls.

Use this mutation contract throughout the service, action, and components:

```ts
type UpdateNodeInput = {
  projectId: string;
  nodeId: string;
  expectedVersion: number;
  status?: NodeStatus;
  plannedCompletedAt?: Date | null;
  actualCompletedAt?: Date | null;
};

type UpdateNodeResult = {
  projectVersion: number;
  changedNodes: Array<{
    id: string;
    status: NodeStatus;
    plannedCompletedAt: Date | null;
    actualCompletedAt: Date | null;
  }>;
  shouldPromptProjectCompletion: boolean;
};
```

- [ ] **Step 1: Write failing transactional service tests**

Test all of these results in one call:

```ts
const result = await updateNode(member, {
  projectId,
  nodeId: firstNodeId,
  expectedVersion: 1,
  status: "COMPLETED",
});

expect(result.projectVersion).toBe(2);
expect(result.shouldPromptProjectCompletion).toBe(false);
expect(await statusOf(firstNodeId)).toBe("COMPLETED");
expect(await statusOf(secondNodeId)).toBe("IN_PROGRESS");
expect(await auditActions(projectId)).toEqual(expect.arrayContaining(["NODE_STATUS_CHANGED", "NODE_AUTO_ADVANCED"]));
```

Also test peer denial, stale version error `VERSION_CONFLICT`, planned date update, and completed-to-in-progress actual-date clearing.

- [ ] **Step 2: Verify failure**

Run: `cd web && npm test -- src/features/timeline/server/update-node.test.ts`  
Expected: FAIL because `updateNode` does not exist.

- [ ] **Step 3: Implement application errors and the transactional update**

Define codes `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `VERSION_CONFLICT`, and `SAVE_FAILED` in `application-error.ts`.

Inside `prisma.$transaction`, `updateNode` must:

1. Load project and ordered nodes.
2. Call `assertProjectAccess`.
3. Compare `project.version` to `expectedVersion`.
4. Apply `transitionNode` for status changes; update `plannedCompletedAt` for plan changes; allow `actualCompletedAt` edits only while the node is `COMPLETED`.
5. Update every changed node.
6. Increment project version with `updateMany({ where: { id, version: expectedVersion } })` and require count `1`.
7. Create audit events with before and after JSON.
8. Return changed nodes, new version, and completion-prompt flag.

- [ ] **Step 4: Implement optimistic inline controls**

`NodeStatusSelect` accepts:

```ts
type Props = {
  projectId: string;
  projectVersion: number;
  nodeId: string;
  value: NodeStatus;
  onCommitted: (result: UpdateNodeResult) => void;
};
```

Use shadcn `Select`. Update local UI immediately, call the action, roll back on `{ ok: false }`, and show a Sonner error. Reverting `COMPLETED` opens `AlertDialog` before sending the mutation.

`NodeDatePicker` uses shadcn `Popover` and `Calendar`; the button text is `计划 YYYY-MM-DD`, `实际 YYYY-MM-DD`, or `未排期` according to status and stored values.

- [ ] **Step 5: Test UI rollback and confirmation**

Use Testing Library to select `已完成`, assert immediate icon change, reject the mocked action, then assert the original value returns and `保存失败，请重试` appears. Separately assert that reverting completion does not call the action until `确认撤销完成` is clicked.

- [ ] **Step 6: Verify and commit**

Run:

```bash
cd web
npm test -- src/features/timeline/server/update-node.test.ts src/features/timeline/components/node-status-select.test.tsx
npm run typecheck
```

Expected: service and UI tests pass.

```bash
git add web/src/features/timeline web/src/lib/application-error.ts
git commit -m "feat: add inline timeline updates"
```

---

### Task 7: Project Detail Drawer and Node Management

**Files:**
- Create: `web/src/features/projects/components/project-drawer.tsx`
- Create: `web/src/features/projects/components/project-form.tsx`
- Create: `web/src/features/projects/components/node-editor.tsx`
- Create: `web/src/features/projects/server/manage-project.ts`
- Create: `web/src/features/projects/manage-actions.ts`
- Create: `web/src/features/audit/server/audit-queries.ts`
- Create: `web/src/features/audit/components/audit-list.tsx`
- Test: `web/src/features/projects/server/manage-project.test.ts`
- Test: `web/src/features/projects/components/node-editor.test.tsx`

**Interfaces:**
- Consumes: authorized project, current version, dnd-kit ordered node IDs.
- Produces: `updateProjectMetadata`, `addProjectNode`, `deleteProjectNode`, `reorderProjectNodes`, and an accessible right-side drawer.

- [ ] **Step 1: Write failing node-management tests**

Cover these cases:

```ts
it("starts the first node added to a blank project", async () => {
  const node = await addProjectNode(member, { projectId, expectedVersion: 1, name: "需求确认" });
  expect(node.status).toBe("IN_PROGRESS");
});

it("deletes a node only after authorized confirmation", async () => {
  await deleteProjectNode(member, { projectId, nodeId, expectedVersion: 2 });
  expect(await prisma.projectNode.findUnique({ where: { id: nodeId } })).toBeNull();
});

it("stores reordered nodes in 100-point increments", async () => {
  await reorderProjectNodes(member, { projectId, expectedVersion: 3, orderedIds: [third, first, second] });
  expect(await orders(projectId)).toEqual([100, 200, 300]);
});
```

- [ ] **Step 2: Verify failure, then implement services**

Run: `cd web && npm test -- src/features/projects/server/manage-project.test.ts`  
Expected: FAIL because node-management services do not exist.

Every service enforces project access, expected version, audit creation, and version increment in one transaction. Reject deleting the final node from an already completed project with `COMPLETED_PROJECT_LOCKED`.

- [ ] **Step 3: Build the drawer and metadata form**

The shadcn `Sheet` is opened by clicking a project name. It has tabs or sections `项目资料`, `节点设置`, `操作记录`. The metadata form edits code, name, customer, and description with Zod validation.

`listProjectAudit(actor, projectId)` first loads project ownership, calls `assertProjectAccess`, then returns the latest 100 events ordered by `createdAt desc`. `AuditList` renders actor, localized action label, changed field summary, and time; it never renders password data or raw request payloads.

- [ ] **Step 4: Build the sortable node editor**

Use dnd-kit keyboard and pointer sensors. Each row has a `GripVertical` icon button with tooltip `拖动排序`, editable name, responsibility fields, `需要 SD 跟进` checkbox, `仅作为上下文` checkbox, and delete icon button.

Delete opens `确认删除节点？`; reorder saves the full ordered ID list once drag ends.

- [ ] **Step 5: Verify accessible editing**

The component test must reorder through keyboard controls, assert rendered order, open delete confirmation, cancel without calling the action, then confirm and assert one action call.

Run:

```bash
cd web
npm test -- src/features/projects/server/manage-project.test.ts src/features/projects/components/node-editor.test.tsx
npm run typecheck
```

Expected: all project drawer tests pass.

- [ ] **Step 6: Commit**

```bash
git add web/src/features/projects
git commit -m "feat: add project drawer and node management"
```

---

### Task 8: Supervisor Team View and Exception Filters

**Files:**
- Create: `web/src/features/timeline/domain/exceptions.ts`
- Test: `web/src/features/timeline/domain/exceptions.test.ts`
- Create: `web/src/features/team/server/team-project-queries.ts`
- Create: `web/src/features/team/components/team-project-groups.tsx`
- Create: `web/src/features/team/components/team-project-filters.tsx`
- Create: `web/src/app/(workspace)/team-projects/page.tsx`
- Modify: `web/src/features/projects/server/project-queries.ts`
- Modify: `web/src/app/(workspace)/projects/page.tsx`
- Test: `web/src/features/team/components/team-project-groups.test.tsx`

**Interfaces:**
- Consumes: supervisor actor, `Asia/Shanghai` current date, complete project timelines.
- Produces: `getNodeException(node, now): "OVERDUE" | "COMPLETED_LATE" | null`, grouped team timeline and URL-based filters.

- [ ] **Step 1: Write failing exception tests**

```ts
expect(getNodeException({ status: "IN_PROGRESS", plannedCompletedAt: "2026-07-21", actualCompletedAt: null }, now)).toBe("OVERDUE");
expect(getNodeException({ status: "COMPLETED", plannedCompletedAt: "2026-07-20", actualCompletedAt: "2026-07-21" }, now)).toBe("COMPLETED_LATE");
expect(getNodeException({ status: "BLOCKED", plannedCompletedAt: null, actualCompletedAt: null }, now)).toBeNull();
```

Use `TZDate` from `@date-fns/tz` with `date-fns` and explicit `Asia/Shanghai` day boundaries; do not compare formatted strings:

```ts
const zone = "Asia/Shanghai";
const plannedDay = startOfDay(new TZDate(node.plannedCompletedAt, zone));
const today = startOfDay(new TZDate(now, zone));
if (node.status !== "COMPLETED" && isBefore(plannedDay, today)) return "OVERDUE";
```

- [ ] **Step 2: Verify failure and implement exception calculation**

Run: `cd web && npm test -- src/features/timeline/domain/exceptions.test.ts`  
Expected: FAIL, then PASS after implementing the pure function.

- [ ] **Step 3: Implement the supervisor-only grouped query**

Call `assertSupervisor(actor)` before querying. Return active users in the team with owned active projects and ordered nodes. Compute per-member `projectCount`, `blockedCount`, and `overdueCount` on the server.

Accept only validated query filters:

```ts
const filterSchema = z.object({
  member: z.string().cuid().optional(),
  exception: z.enum(["blocked", "overdue"]).optional(),
  q: z.string().trim().max(100).optional(),
});
```

- [ ] **Step 4: Build grouped UI and filters**

Render one collapsible section per member. Group header copy follows `林悦 · 12 个项目 · 2 个异常`. Expanded content reuses `ProjectTimeline`; collapsed groups retain their counts. Filters update URL search parameters so refresh and sharing preserve state.

Apply the same exception calculation to the personal query. Add counts `在行项目`, `阻塞`, and `逾期` above the personal timeline, plus URL-based filters `全部项目`, `仅看阻塞`, and `仅看逾期`. The personal query must still force `ownerId: actor.id` regardless of URL parameters.

- [ ] **Step 5: Verify role and rendering behavior**

Tests must assert that members receive `FORBIDDEN`, supervisors see every team member, collapsed groups hide rows, and selecting `仅看阻塞` removes projects without blocked nodes.

Run:

```bash
cd web
npm test -- src/features/timeline/domain/exceptions.test.ts src/features/team/components/team-project-groups.test.tsx
npm run typecheck
```

Expected: exception and grouped-view tests pass.

- [ ] **Step 6: Commit**

```bash
git add web/src/features/team web/src/features/timeline/domain web/src/app/'(workspace)'/team-projects
git commit -m "feat: add supervisor team timeline"
```

---

### Task 9: Project Completion, Archive, Restore, and Celebration

**Files:**
- Create: `web/src/features/projects/server/complete-project.ts`
- Create: `web/src/features/projects/complete-actions.ts`
- Create: `web/src/features/projects/components/complete-project-dialog.tsx`
- Create: `web/src/features/projects/components/completion-celebration.tsx`
- Create: `web/src/app/(workspace)/completed/page.tsx`
- Test: `web/src/features/projects/server/complete-project.test.ts`
- Test: `web/src/features/projects/components/completion-celebration.test.tsx`

**Interfaces:**
- Consumes: `shouldPromptProjectCompletion`, actor, project version.
- Produces: `completeProject(actor, input)`, `restoreProject(actor, input)`, one-shot accessible celebration UI.

- [ ] **Step 1: Write failing completion service tests**

```ts
it("refuses to complete a project with unfinished nodes", async () => {
  await expect(completeProject(member, { projectId, expectedVersion: 4 })).rejects.toMatchObject({ code: "PROJECT_HAS_OPEN_NODES" });
});

it("archives a fully completed project after confirmation", async () => {
  const result = await completeProject(member, { projectId, expectedVersion: 5 });
  expect(result.status).toBe("COMPLETED");
  expect(result.completedAt).toBeInstanceOf(Date);
});

it("allows only a supervisor to restore a completed team project", async () => {
  await expect(restoreProject(member, { projectId, expectedVersion: 6 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(restoreProject(supervisor, { projectId, expectedVersion: 6 })).resolves.toMatchObject({ status: "ACTIVE" });
});
```

- [ ] **Step 2: Verify failure, then implement completion transactions**

Run: `cd web && npm test -- src/features/projects/server/complete-project.test.ts`  
Expected: FAIL because completion services do not exist.

Completion sets status, timestamp, version, and audit event in one transaction. Restore clears `completedAt`, sets `ACTIVE`, increments version, and records `PROJECT_RESTORED`.

- [ ] **Step 3: Implement explicit confirmation and one-shot celebration**

Open the dialog only when node update returns `shouldPromptProjectCompletion: true`. Copy is `所有节点已完成，确认 SD 工作已结束？` with `暂不结束` and `确认完成`.

`CompletionCelebration` calls `canvas-confetti` only when `window.matchMedia("(prefers-reduced-motion: reduce)").matches` is false. Render static heading `项目已完成` in both modes. Run the animation once and unmount it after two seconds.

- [ ] **Step 4: Build completed-project archive**

Query completed projects by the same visibility rules as active projects. Display project name, customer, owner, and completion date. Show `恢复为进行中` only to supervisors.

- [ ] **Step 5: Verify celebration accessibility and commit**

Mock `matchMedia` and `canvas-confetti`; assert no animation call under reduced motion, exactly one call otherwise, and static success copy in both cases.

Run:

```bash
cd web
npm test -- src/features/projects/server/complete-project.test.ts src/features/projects/components/completion-celebration.test.tsx
npm run typecheck
```

Expected: completion and reduced-motion tests pass.

```bash
git add web/src/features/projects web/src/app/'(workspace)'/completed
git commit -m "feat: add project completion and archive"
```

---

### Task 10: Template Management UI

**Files:**
- Create: `web/src/features/templates/actions.ts`
- Create: `web/src/features/templates/components/template-list.tsx`
- Create: `web/src/features/templates/components/template-editor.tsx`
- Create: `web/src/app/(workspace)/templates/page.tsx`
- Test: `web/src/features/templates/components/template-editor.test.tsx`

**Interfaces:**
- Consumes: Task 4 template services and supervisor guard.
- Produces: supervisor CRUD UI and member read-only template preview.

- [ ] **Step 1: Write the failing role-behavior test**

```tsx
it("renders templates read-only for members", () => {
  render(<TemplateList role="MEMBER" templates={templates} />);
  expect(screen.getByText("标准 SD 流程")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "编辑模板" })).not.toBeInTheDocument();
});

it("lets supervisors reorder template nodes", async () => {
  render(<TemplateEditor template={template} onSave={onSave} />);
  await reorderByKeyboard("报价确认", "需求确认");
  await user.click(screen.getByRole("button", { name: "保存模板" }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ nodes: ["报价确认", "需求确认", "方案评审"] }));
});
```

- [ ] **Step 2: Verify failure and implement the page**

Run: `cd web && npm test -- src/features/templates/components/template-editor.test.tsx`  
Expected: FAIL because template UI does not exist.

The page lists template name and ordered node names. Supervisors receive commands `新建模板`, `编辑模板`, and `删除模板`; members see no mutation controls. Deletion confirmation states that existing projects are unaffected.

- [ ] **Step 3: Wire actions and verify**

Actions call `requireUser`, delegate to Task 4 services, revalidate `/templates`, and return typed success/error results.

Run:

```bash
cd web
npm test -- src/features/templates/components/template-editor.test.tsx
npm run typecheck
```

Expected: template role and ordering tests pass.

- [ ] **Step 4: Commit**

```bash
git add web/src/features/templates web/src/app/'(workspace)'/templates
git commit -m "feat: add template management interface"
```

---

### Task 11: Account and Team Administration

**Files:**
- Create: `web/src/features/team/server/user-service.ts`
- Create: `web/src/features/team/user-schemas.ts`
- Create: `web/src/features/team/user-actions.ts`
- Create: `web/src/features/team/components/team-member-table.tsx`
- Create: `web/src/features/team/components/team-member-dialog.tsx`
- Create: `web/src/app/(workspace)/team/page.tsx`
- Test: `web/src/features/team/server/user-service.test.ts`

**Interfaces:**
- Consumes: admin guard, Prisma `User`, bcrypt.
- Produces: `createUser`, `updateUserRole`, `setUserActive`, and an admin-only team page.

- [ ] **Step 1: Write failing admin-service tests**

Test that an admin can create a member with a hashed password, a supervisor cannot create accounts, disabling the current admin is rejected with `CANNOT_DISABLE_SELF`, and login identifiers remain unique.

Use this assertion for password storage:

```ts
expect(created.passwordHash).not.toBe("ChangeMe123!");
expect(await bcrypt.compare("ChangeMe123!", created.passwordHash)).toBe(true);
```

- [ ] **Step 2: Verify failure, then implement services**

Run: `cd web && npm test -- src/features/team/server/user-service.test.ts`  
Expected: FAIL because user services do not exist.

Validate login as 3–50 ASCII letters, digits, dots, underscores, or hyphens; password as 10–100 characters; role as the exact Prisma enum. Every mutation starts with `assertAdmin(actor)`.

- [ ] **Step 3: Build the admin-only interface**

The table shows name, login, role, status, and actions. Use dialogs for `新增成员`, role change, password reset, and activation toggle. Do not expose password hashes or audit JSON to the browser.

Non-admin requests to `/team` redirect to `/projects` after the server guard fails.

- [ ] **Step 4: Verify and commit**

Run:

```bash
cd web
npm test -- src/features/team/server/user-service.test.ts
npm run typecheck
npm run lint
```

Expected: all user-service tests pass.

```bash
git add web/src/features/team web/src/app/'(workspace)'/team
git commit -m "feat: add team account administration"
```

---

### Task 12: End-to-End Verification and Portable Deployment

**Files:**
- Create: `web/playwright.config.ts`
- Create: `web/e2e/auth.setup.ts`
- Create: `web/e2e/member-projects.spec.ts`
- Create: `web/e2e/supervisor-projects.spec.ts`
- Create: `web/e2e/completion.spec.ts`
- Create: `web/Dockerfile`
- Create: `web/.dockerignore`
- Modify: `docker-compose.yml`
- Create: `README.md`

**Interfaces:**
- Consumes: complete application, seeded users, PostgreSQL health check.
- Produces: browser-level acceptance coverage, production image, cloud/private deployment instructions.

- [ ] **Step 1: Configure Playwright and write failing acceptance tests**

Configure Chromium only, desktop viewport `{ width: 1440, height: 1000 }`, `baseURL: "http://127.0.0.1:3000"`, trace on first retry, and web server command `npm run dev`.

Write these scenarios with role-based storage state:

```ts
test("member sees complete owned timelines and cannot open team projects", async ({ page }) => {
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "我的项目" })).toBeVisible();
  await expect(page.getByText("需求确认")).toBeVisible();
  await page.goto("/team-projects");
  await expect(page).toHaveURL(/\/projects$/);
});

test("supervisor filters blocked projects by member group", async ({ page }) => {
  await page.goto("/team-projects?exception=blocked");
  await expect(page.getByText(/个异常/).first()).toBeVisible();
  await expect(page.getByText("阻塞").first()).toBeVisible();
});

test("final node completion requires confirmation", async ({ page }) => {
  await page.goto("/projects");
  await completeFinalOpenNode(page);
  await expect(page.getByText("所有节点已完成，确认 SD 工作已结束？")).toBeVisible();
  await page.getByRole("button", { name: "确认完成" }).click();
  await expect(page.getByRole("heading", { name: "项目已完成" })).toBeVisible();
});
```

- [ ] **Step 2: Run E2E tests to expose remaining gaps**

Run:

```bash
cd web
npx playwright install chromium
npm run test:e2e
```

Expected: each failure, if any, identifies an unmet acceptance criterion through a specific selector, route guard, or workflow assertion. Do not proceed to deployment verification while any scenario fails.

- [ ] **Step 3: Fix only acceptance gaps and add regression assertions**

For each failure, fix the owning feature module and add the smallest unit/integration assertion that would have caught it. Do not add Excel, mobile, notification, PPT, CRM, or dependency-graph code.

- [ ] **Step 4: Add production containers**

Create `web/Dockerfile` using `node:24-bookworm-slim` with dependency, build, and runtime stages. Run as a non-root user, expose `3000`, and start with `npm run start`:

```dockerfile
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

FROM node:24-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

FROM node:24-bookworm-slim AS runner
ENV NODE_ENV=production
WORKDIR /app
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs
COPY --from=builder --chown=nextjs:nodejs /app/package.json /app/package-lock.json ./
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
USER nextjs
EXPOSE 3000
CMD ["npm", "run", "start"]
```

Extend `docker-compose.yml` with `web`:

```yaml
web:
  build: ./web
  environment:
    DATABASE_URL: postgresql://sd_user:sd_password@db:5432/sd_projects
    AUTH_SECRET: ${AUTH_SECRET}
    APP_TIMEZONE: Asia/Shanghai
  ports:
    - "3000:3000"
  depends_on:
    db:
      condition: service_healthy
```

The README documents local setup, seed accounts, password-change warning, migrations, backup responsibility, cloud database `DATABASE_URL`, reverse-proxy expectation, and private deployment.

- [ ] **Step 5: Run the complete verification suite**

Run:

```bash
cd web
npm test
npm run typecheck
npm run lint
npm run build
npm run test:e2e
cd ..
docker compose build web
docker compose up -d
docker compose ps
```

Expected:

- Unit and integration tests: PASS
- Typecheck: exit `0`
- ESLint: exit `0`
- Next.js production build: exit `0`
- Playwright Chromium suite: PASS
- Docker image build: exit `0`
- `db` reports healthy and `web` reports running

- [ ] **Step 6: Perform desktop visual QA**

Capture Playwright screenshots at `1280x800`, `1440x1000`, and `1920x1080`. Verify:

- The project column remains fixed during horizontal scroll.
- Every node name, status select, icon, and date stays inside its `h-36` row.
- Member groups expand and collapse without overlap.
- Blocked and overdue semantics remain distinguishable without decorative color use.
- Completion confirmation and static reduced-motion success state are readable.

- [ ] **Step 7: Commit**

```bash
git add README.md docker-compose.yml web/Dockerfile web/.dockerignore web/playwright.config.ts web/e2e web/src
git commit -m "test: verify SD project management MVP"
```

---

## Final Release Gate

Before calling the MVP complete, run from the repository root:

```bash
git status --short
cd web
npm test
npm run typecheck
npm run lint
npm run build
npm run test:e2e
cd ..
docker compose config --quiet
```

Expected: the worktree contains only intentional changes; every command exits `0`. Confirm through code search and UI inspection that no Excel import/export control, route, package, or service was introduced.
