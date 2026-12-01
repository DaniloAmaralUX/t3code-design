import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import * as EnvironmentAuth from "../auth/EnvironmentAuth.ts";
import { requestUrl } from "../requestUrl.ts";
import {
  StudioStore,
  type StudioArtifactKind,
  type StudioTaskPriority,
  type StudioTaskStatus,
} from "./store.ts";

const STUDIO_PREVIEW_CSP =
  "sandbox allow-scripts; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; frame-ancestors 'self'";

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const store = new StudioStore();

const requireStudioSession = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const serverAuth = yield* EnvironmentAuth.EnvironmentAuth;
  return yield* serverAuth.authenticateHttpRequest(request).pipe(
    Effect.as(true),
    Effect.orElseSucceed(() => false),
  );
});

const readJsonRecord = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const raw = yield* request.json.pipe(Effect.orElseSucceed(() => null));
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return null;
});

const jsonResponse = (body: unknown, status = 200) =>
  HttpServerResponse.jsonUnsafe(body, { status });

const unauthorizedResponse = () => jsonResponse({ error: "Sessão não autenticada." }, 401);

const isTaskStatus = (v: unknown): v is StudioTaskStatus =>
  v === "Backlog" || v === "Doing" || v === "Review" || v === "Done";

const isTaskPriority = (v: unknown): v is StudioTaskPriority =>
  v === "urgent" || v === "high" || v === "medium" || v === "low";

const isArtifactKind = (v: unknown): v is StudioArtifactKind =>
  v === "html" || v === "svg" || v === "code";

const getString = (obj: Record<string, unknown>, key: string): string | undefined =>
  typeof obj[key] === "string" ? obj[key] : undefined;

const getBoolean = (obj: Record<string, unknown>, key: string): boolean | undefined =>
  typeof obj[key] === "boolean" ? obj[key] : undefined;

const getNumber = (obj: Record<string, unknown>, key: string): number | undefined =>
  typeof obj[key] === "number" && Number.isFinite(obj[key]) ? obj[key] : undefined;

const getStringArray = (obj: Record<string, unknown>, key: string): string[] | undefined =>
  Array.isArray(obj[key])
    ? obj[key].filter((item): item is string => typeof item === "string")
    : undefined;

const layerSnapshotGet = HttpRouter.add(
  "GET",
  "/api/studio/snapshot",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    return jsonResponse(store.getSnapshot());
  }),
);

const layerTasksPost = HttpRouter.add(
  "POST",
  "/api/studio/tasks",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const body = yield* readJsonRecord;
    const title = body ? getString(body, "title")?.trim() : undefined;
    if (!body || !title) {
      return jsonResponse({ error: "Título da task é obrigatório." }, 400);
    }
    const statusRaw = body.status;
    const priorityRaw = body.priority;
    const task = store.createTask({
      title,
      description: getString(body, "description"),
      status: isTaskStatus(statusRaw) ? statusRaw : undefined,
      priority: isTaskPriority(priorityRaw) ? priorityRaw : undefined,
      labels: getStringArray(body, "labels"),
      assignee: getString(body, "assignee"),
      epic: getBoolean(body, "epic"),
    });
    return jsonResponse({ task, snapshot: store.getSnapshot() }, 201);
  }),
);

const layerTasksPatch = HttpRouter.add(
  "PATCH",
  "/api/studio/tasks",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const body = yield* readJsonRecord;
    const id = body ? getString(body, "id") : undefined;
    if (!body || !id) {
      return jsonResponse({ error: "id da task é obrigatório." }, 400);
    }
    const updated = store.updateTask(id, {
      title: getString(body, "title"),
      description: getString(body, "description"),
      status: isTaskStatus(body.status) ? body.status : undefined,
      priority: isTaskPriority(body.priority) ? body.priority : undefined,
      labels: getStringArray(body, "labels"),
      assignee: getString(body, "assignee"),
      epic: getBoolean(body, "epic"),
    });
    if (!updated) {
      return jsonResponse({ error: "Task não encontrada." }, 404);
    }
    return jsonResponse({ task: updated, snapshot: store.getSnapshot() });
  }),
);

const layerTasksDelete = HttpRouter.add(
  "DELETE",
  "/api/studio/tasks",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const request = yield* HttpServerRequest.HttpServerRequest;
    const url = requestUrl(request);
    const id = Option.isSome(url) ? url.value.searchParams.get("id") : null;
    if (!id) {
      return jsonResponse({ error: "id é obrigatório." }, 400);
    }
    store.deleteTask(id);
    return jsonResponse({ ok: true, snapshot: store.getSnapshot() });
  }),
);

const layerDocsPost = HttpRouter.add(
  "POST",
  "/api/studio/docs",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const body = yield* readJsonRecord;
    const title = body ? getString(body, "title")?.trim() : undefined;
    if (!body || !title) {
      return jsonResponse({ error: "Título do documento é obrigatório." }, 400);
    }
    const doc = store.createDoc({
      title,
      folder: getString(body, "folder"),
      content: getString(body, "content"),
      core: getBoolean(body, "core"),
      author: getString(body, "author"),
    });
    return jsonResponse({ doc, snapshot: store.getSnapshot() }, 201);
  }),
);

const layerDocsPatch = HttpRouter.add(
  "PATCH",
  "/api/studio/docs",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const body = yield* readJsonRecord;
    if (!body) {
      return jsonResponse({ error: "JSON inválido." }, 400);
    }
    const action = getString(body, "action") ?? "save";

    if (action === "restore") {
      const id = getString(body, "id");
      const revisionId = getString(body, "revisionId");
      if (!(id && revisionId)) {
        return jsonResponse({ error: "id e revisionId obrigatórios." }, 400);
      }
      const doc = store.restoreDocRevision(id, revisionId);
      if (!doc) return jsonResponse({ error: "Revisão não encontrada." }, 404);
      return jsonResponse({ doc, snapshot: store.getSnapshot() });
    }

    if (action === "decide_proposal") {
      const proposalId = getString(body, "proposalId");
      const decision = body.decision;
      if (!proposalId || (decision !== "approved" && decision !== "rejected")) {
        return jsonResponse({ error: "proposalId e decision válidos obrigatórios." }, 400);
      }
      const res = store.decideDocProposal(proposalId, decision);
      if (!res.proposal) return jsonResponse({ error: "Proposta não encontrada." }, 404);
      return jsonResponse({ ...res, snapshot: store.getSnapshot() });
    }

    const id = getString(body, "id");
    if (!id) {
      return jsonResponse({ error: "id do documento é obrigatório." }, 400);
    }
    const result = store.saveDoc({
      id,
      title: getString(body, "title"),
      folder: getString(body, "folder"),
      content: getString(body, "content"),
      core: getBoolean(body, "core"),
      summary: getString(body, "summary"),
      author: getString(body, "author"),
      asProposal: getBoolean(body, "asProposal"),
    });
    if (!result.doc) {
      return jsonResponse({ error: "Documento não encontrado." }, 404);
    }
    return jsonResponse({ ...result, snapshot: store.getSnapshot() });
  }),
);

const layerDocsDelete = HttpRouter.add(
  "DELETE",
  "/api/studio/docs",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const request = yield* HttpServerRequest.HttpServerRequest;
    const url = requestUrl(request);
    const id = Option.isSome(url) ? url.value.searchParams.get("id") : null;
    if (!id) return jsonResponse({ error: "id é obrigatório." }, 400);
    store.deleteDoc(id);
    return jsonResponse({ ok: true, snapshot: store.getSnapshot() });
  }),
);

const layerArtifactsPost = HttpRouter.add(
  "POST",
  "/api/studio/artifacts",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const body = yield* readJsonRecord;
    const title = body ? getString(body, "title")?.trim() : undefined;
    const code = body ? getString(body, "code") : undefined;
    if (!body || !title || code === undefined) {
      return jsonResponse({ error: "title e code são obrigatórios." }, 400);
    }
    const kind = isArtifactKind(body.kind) ? body.kind : "html";
    const artifact = store.createArtifact({
      title,
      kind,
      code,
      author: getString(body, "author"),
    });
    return jsonResponse({ artifact, snapshot: store.getSnapshot() }, 201);
  }),
);

const layerArtifactsPatch = HttpRouter.add(
  "PATCH",
  "/api/studio/artifacts",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const body = yield* readJsonRecord;
    const id = body ? getString(body, "id") : undefined;
    const actionRaw = body ? getString(body, "action") : undefined;
    if (
      !body ||
      !id ||
      (actionRaw !== "update_code" &&
        actionRaw !== "use_version" &&
        actionRaw !== "publish" &&
        actionRaw !== "unpublish")
    ) {
      return jsonResponse({ error: "id e action válidos obrigatórios." }, 400);
    }
    const artifact = store.updateArtifact({
      id,
      action: actionRaw,
      code: getString(body, "code"),
      title: getString(body, "title"),
      version: getNumber(body, "version"),
      author: getString(body, "author"),
    });
    if (!artifact) {
      return jsonResponse({ error: "Artifact ou versão não encontrado." }, 404);
    }
    return jsonResponse({
      artifact,
      previewUrl: `/api/studio/preview/${artifact.slug}`,
      snapshot: store.getSnapshot(),
    });
  }),
);

const layerArtifactsDelete = HttpRouter.add(
  "DELETE",
  "/api/studio/artifacts",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const request = yield* HttpServerRequest.HttpServerRequest;
    const url = requestUrl(request);
    const id = Option.isSome(url) ? url.value.searchParams.get("id") : null;
    if (!id) return jsonResponse({ error: "id é obrigatório." }, 400);
    store.deleteArtifact(id);
    return jsonResponse({ ok: true, snapshot: store.getSnapshot() });
  }),
);

const layerArtifactPreviewGet = HttpRouter.add(
  "GET",
  "/api/studio/preview/*",
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const url = requestUrl(request);
    if (Option.isNone(url)) {
      return HttpServerResponse.text("Bad Request", { status: 400 });
    }
    const slug = url.value.pathname.slice("/api/studio/preview/".length);
    const artifact = store.getPublishedArtifactBySlug(slug);
    if (!artifact) {
      return HttpServerResponse.text("Mini-app não encontrado ou não publicado.", {
        status: 404,
      });
    }
    const html =
      artifact.kind === "svg"
        ? `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(artifact.title)}</title></head><body style="margin:0;min-height:100vh;background:#0c0c09;display:grid;place-items:center">${artifact.code}</body></html>`
        : artifact.code;
    return HttpServerResponse.text(html, {
      status: 200,
      contentType: "text/html; charset=utf-8",
      headers: {
        "Content-Security-Policy": STUDIO_PREVIEW_CSP,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  }),
);

const layerPersonasPost = HttpRouter.add(
  "POST",
  "/api/studio/personas",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const body = yield* readJsonRecord;
    const name = body ? getString(body, "name")?.trim() : undefined;
    const handle = body ? getString(body, "handle")?.trim() : undefined;
    const instructions = body ? getString(body, "instructions")?.trim() : undefined;
    if (!body || !name || !handle || !instructions) {
      return jsonResponse({ error: "name, handle e instructions são obrigatórios." }, 400);
    }
    const persona = store.createPersona({
      name,
      handle,
      role: getString(body, "role"),
      instructions,
      accent: getString(body, "accent"),
    });
    return jsonResponse({ persona, snapshot: store.getSnapshot() }, 201);
  }),
);

const layerPersonasDelete = HttpRouter.add(
  "DELETE",
  "/api/studio/personas",
  Effect.gen(function* () {
    if (!(yield* requireStudioSession)) return unauthorizedResponse();
    const request = yield* HttpServerRequest.HttpServerRequest;
    const url = requestUrl(request);
    const id = Option.isSome(url) ? url.value.searchParams.get("id") : null;
    if (!id) return jsonResponse({ error: "id é obrigatório." }, 400);
    store.deletePersona(id);
    return jsonResponse({ ok: true, snapshot: store.getSnapshot() });
  }),
);

export const layerStudioRoutes = Layer.mergeAll(
  layerSnapshotGet,
  layerTasksPost,
  layerTasksPatch,
  layerTasksDelete,
  layerDocsPost,
  layerDocsPatch,
  layerDocsDelete,
  layerArtifactsPost,
  layerArtifactsPatch,
  layerArtifactsDelete,
  layerArtifactPreviewGet,
  layerPersonasPost,
  layerPersonasDelete,
);
