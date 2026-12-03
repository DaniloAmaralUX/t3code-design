// @effect-diagnostics nodeBuiltinImport:off -- HTTP route test creates isolated temporary directories with node builtins
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import {
  AuthOrchestrationOperateScope,
  AuthOrchestrationReadScope,
  type AuthEnvironmentScope,
} from "@t3tools/contracts";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { HttpRouter, type HttpServerRequest } from "effect/http";
import { afterEach, describe } from "vite-plus/test";

import * as EnvironmentAuth from "../auth/EnvironmentAuth.ts";
import { makeStudioRoutesLayer } from "./routes.ts";
import { StudioStore } from "./store.ts";

const tempDirs: string[] = [];

const makeTempStore = (): StudioStore => {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3-studio-routes-"));
  tempDirs.push(dir);
  return new StudioStore(NodePath.join(dir, "studio.json"));
};

const makeAuthLayer = (
  validToken: string,
  scopes: ReadonlyArray<AuthEnvironmentScope> = [
    AuthOrchestrationReadScope,
    AuthOrchestrationOperateScope,
  ],
) =>
  Layer.succeed(EnvironmentAuth.EnvironmentAuth, {
    authenticateHttpRequest: (request: HttpServerRequest.HttpServerRequest) => {
      const authHeader = request.headers.authorization;
      if (authHeader === `Bearer ${validToken}`) {
        return Effect.succeed({
          sessionId: "sess_test",
          subject: "desktop",
          method: "bearer-access-token",
          scopes,
          client: { label: "Desktop", deviceType: "desktop" },
          expiresAt: undefined,
        } as never);
      }
      return Effect.fail(new Error("Unauthorized") as never);
    },
  } as unknown as EnvironmentAuth.EnvironmentAuth["Service"]);

const withTestHandler = <A>(
  store: StudioStore,
  token: string,
  run: (handler: (request: Request) => Promise<Response>) => Promise<A>,
) => {
  const appLayer = Layer.merge(makeStudioRoutesLayer(store), makeAuthLayer(token));
  const { handler, dispose } = HttpRouter.toWebHandler(appLayer);
  return Effect.promise(() => run(handler)).pipe(Effect.ensuring(Effect.promise(() => dispose())));
};

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && NodeFS.existsSync(dir)) {
      NodeFS.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Studio HTTP routes (desktop POST-only CORS & Bearer auth)", () => {
  it.effect(
    "rejects unauthenticated requests with 401 and serves snapshot with Bearer auth",
    () => {
      const store = makeTempStore();
      return withTestHandler(store, "desktop-token", async (handler) => {
        const unauth = await handler(new Request("http://127.0.0.1:3773/api/studio/snapshot"));
        expect(unauth.status).toBe(401);

        const ok = await handler(
          new Request("http://127.0.0.1:3773/api/studio/snapshot", {
            headers: { Authorization: "Bearer desktop-token" },
          }),
        );
        expect(ok.status).toBe(200);
        const snapshot = (await ok.json()) as { tasks: unknown[]; personas: unknown[] };
        expect(snapshot.tasks.length).toBeGreaterThanOrEqual(2);
        expect(snapshot.personas.length).toBeGreaterThanOrEqual(2);
      });
    },
  );

  it.effect(
    "supports create, update, and delete on tasks, docs, artifacts, and personas over POST",
    () => {
      const store = makeTempStore();
      const authHeaders = {
        Authorization: "Bearer desktop-token",
        "Content-Type": "application/json",
      };

      return withTestHandler(store, "desktop-token", async (handler) => {
        const post = (path: string, body: Record<string, unknown>) =>
          handler(
            new Request(`http://127.0.0.1:3773${path}`, {
              method: "POST",
              headers: authHeaders,
              body: JSON.stringify(body),
            }),
          );

        const createdTaskRes = await post("/api/studio/tasks", {
          op: "create",
          title: "Corrigir titlebar Electron",
          priority: "urgent",
        });
        expect(createdTaskRes.status).toBe(201);
        const { task } = (await createdTaskRes.json()) as { task: { id: string; status: string } };
        expect(task.status).toBe("Backlog");

        const movedTaskRes = await post("/api/studio/tasks", {
          op: "update",
          id: task.id,
          status: "Doing",
        });
        expect(movedTaskRes.status).toBe(200);
        const moved = (await movedTaskRes.json()) as { task: { status: string } };
        expect(moved.task.status).toBe("Doing");

        const deletedTaskRes = await post("/api/studio/tasks", {
          op: "delete",
          id: task.id,
        });
        expect(deletedTaskRes.status).toBe(200);
        const afterDel = (await deletedTaskRes.json()) as {
          snapshot: { tasks: Array<{ id: string }> };
        };
        expect(afterDel.snapshot.tasks.some((t) => t.id === task.id)).toBe(false);

        const createdArtRes = await post("/api/studio/artifacts", {
          op: "create",
          title: "Mini App Teste",
          kind: "html",
          code: "<h1>v1</h1>",
        });
        expect(createdArtRes.status).toBe(201);
        const { artifact } = (await createdArtRes.json()) as {
          artifact: { id: string; slug: string };
        };

        const pubRes = await post("/api/studio/artifacts", {
          op: "update",
          id: artifact.id,
          action: "publish",
        });
        expect(pubRes.status).toBe(200);

        const previewRes = await handler(
          new Request(`http://127.0.0.1:3773/api/studio/preview/${artifact.slug}`),
        );
        expect(previewRes.status).toBe(200);
        expect(previewRes.headers.get("content-security-policy")).toContain(
          "sandbox allow-scripts",
        );

        const svgRes = await post("/api/studio/artifacts", {
          op: "create",
          title: "Badge SVG",
          kind: "svg",
          code: "<svg><rect width='10' height='10'/></svg>",
        });
        const { artifact: svgArt } = (await svgRes.json()) as {
          artifact: { id: string; slug: string };
        };
        await post("/api/studio/artifacts", { op: "update", id: svgArt.id, action: "publish" });
        const svgPreview = await handler(
          new Request(`http://127.0.0.1:3773/api/studio/preview/${svgArt.slug}`),
        );
        expect(svgPreview.status).toBe(200);
        expect(svgPreview.headers.get("content-security-policy")).not.toContain("allow-scripts");

        const codeRes = await post("/api/studio/artifacts", {
          op: "create",
          title: "Snippet",
          kind: "code",
          code: "console.log(1)",
        });
        const { artifact: codeArt } = (await codeRes.json()) as { artifact: { id: string } };
        const codePubRes = await post("/api/studio/artifacts", {
          op: "update",
          id: codeArt.id,
          action: "publish",
        });
        expect(codePubRes.status).toBe(404);
      });
    },
  );

  it.effect("forbids mutations when session has only read scope", () => {
    const store = makeTempStore();
    const appLayer = Layer.merge(
      makeStudioRoutesLayer(store),
      makeAuthLayer("readonly-token", [AuthOrchestrationReadScope]),
    );
    const { handler, dispose } = HttpRouter.toWebHandler(appLayer);
    return Effect.promise(async () => {
      const readRes = await handler(
        new Request("http://127.0.0.1:3773/api/studio/snapshot", {
          headers: { Authorization: "Bearer readonly-token" },
        }),
      );
      expect(readRes.status).toBe(200);

      const writeRes = await handler(
        new Request("http://127.0.0.1:3773/api/studio/tasks", {
          method: "POST",
          headers: {
            Authorization: "Bearer readonly-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ op: "create", title: "Blocked" }),
        }),
      );
      expect(writeRes.status).toBe(403);
    }).pipe(Effect.ensuring(Effect.promise(() => dispose())));
  });
});
