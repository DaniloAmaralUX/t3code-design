import {
  AuthOrchestrationOperateScope,
  AuthOrchestrationReadScope,
  type AuthEnvironmentScope,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import * as EnvironmentAuth from "../auth/EnvironmentAuth.ts";
import * as ServerConfig from "../config.ts";
import { requestUrl } from "../requestUrl.ts";
import {
  StudioStore,
  type StudioArtifactKind,
  type StudioTaskPriority,
  type StudioTaskStatus,
} from "./store.ts";

const STUDIO_HTML_PREVIEW_CSP =
  "sandbox allow-scripts; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; frame-ancestors 'self'";

const STUDIO_SVG_PREVIEW_CSP =
  "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; frame-ancestors 'self'";

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const safeDecodeSlug = (rawSlug: string): string => {
  try {
    return decodeURIComponent(rawSlug);
  } catch {
    return rawSlug;
  }
};

const jsonResponse = (body: unknown, status = 200) =>
  HttpServerResponse.jsonUnsafe(body, { status });

type StudioAuthOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly status: 401 | 403 | 500; readonly error: string };

const requireStudioAccess = Effect.fn("studio.requireAccess")(function* (
  requiredScope: AuthEnvironmentScope,
): Effect.fn.Return<
  StudioAuthOutcome,
  never,
  HttpServerRequest.HttpServerRequest | EnvironmentAuth.EnvironmentAuth
> {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const serverAuth = yield* EnvironmentAuth.EnvironmentAuth;
  return yield* serverAuth.authenticateHttpRequest(request).pipe(
    Effect.map((session): StudioAuthOutcome =>
      session.scopes.includes(requiredScope)
        ? { ok: true }
        : { ok: false, status: 403, error: "Permissão insuficiente para o Studio." },
    ),
    Effect.catch((error): Effect.Effect<StudioAuthOutcome> =>
      Effect.succeed<StudioAuthOutcome>(
        EnvironmentAuth.isServerAuthInternalError(error)
          ? { ok: false, status: 500, error: "Erro interno de autenticação." }
          : { ok: false, status: 401, error: "Sessão não autenticada." },
      ),
    ),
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

const handleTaskCreate = (store: StudioStore, body: Record<string, unknown>) => {
  const title = getString(body, "title")?.trim();
  if (!title) {
    return jsonResponse({ error: "Título da task é obrigatório." }, 400);
  }
  const task = store.createTask({
    title,
    description: getString(body, "description"),
    status: isTaskStatus(body.status) ? body.status : undefined,
    priority: isTaskPriority(body.priority) ? body.priority : undefined,
    labels: getStringArray(body, "labels"),
    assignee: getString(body, "assignee"),
    epic: getBoolean(body, "epic"),
  });
  return jsonResponse({ task, snapshot: store.getSnapshot() }, 201);
};

const handleTaskUpdate = (store: StudioStore, body: Record<string, unknown>) => {
  const id = getString(body, "id");
  if (!id) {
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
};

const handleTaskDelete = (store: StudioStore, id: string | undefined) => {
  if (!id) {
    return jsonResponse({ error: "id é obrigatório." }, 400);
  }
  store.deleteTask(id);
  return jsonResponse({ ok: true, snapshot: store.getSnapshot() });
};

const handleDocCreate = (store: StudioStore, body: Record<string, unknown>) => {
  const title = getString(body, "title")?.trim();
  if (!title) {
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
};

const handleDocUpdate = (store: StudioStore, body: Record<string, unknown>) => {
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
};

const handleDocDelete = (store: StudioStore, id: string | undefined) => {
  if (!id) return jsonResponse({ error: "id é obrigatório." }, 400);
  store.deleteDoc(id);
  return jsonResponse({ ok: true, snapshot: store.getSnapshot() });
};

const handleArtifactCreate = (store: StudioStore, body: Record<string, unknown>) => {
  const title = getString(body, "title")?.trim();
  const code = getString(body, "code");
  if (!title || code === undefined) {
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
};

const handleArtifactUpdate = (store: StudioStore, body: Record<string, unknown>) => {
  const id = getString(body, "id");
  const actionRaw = getString(body, "action");
  if (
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
};

const handleArtifactDelete = (store: StudioStore, id: string | undefined) => {
  if (!id) return jsonResponse({ error: "id é obrigatório." }, 400);
  store.deleteArtifact(id);
  return jsonResponse({ ok: true, snapshot: store.getSnapshot() });
};

const handlePersonaCreate = (store: StudioStore, body: Record<string, unknown>) => {
  const name = getString(body, "name")?.trim();
  const handle = getString(body, "handle")?.trim();
  const instructions = getString(body, "instructions")?.trim();
  if (!name || !handle || !instructions) {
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
};

const handlePersonaDelete = (store: StudioStore, id: string | undefined) => {
  if (!id) return jsonResponse({ error: "id é obrigatório." }, 400);
  store.deletePersona(id);
  return jsonResponse({ ok: true, snapshot: store.getSnapshot() });
};

// All mutations use POST (`op: create | update | delete`) to stay within T3's browser CORS methods (GET, POST, OPTIONS).
const makeStudioPostRoute = (
  path: HttpRouter.PathInput,
  dispatch: (body: Record<string, unknown>) => HttpServerResponse.HttpServerResponse,
) =>
  HttpRouter.add(
    "POST",
    path,
    Effect.gen(function* () {
      const auth = yield* requireStudioAccess(AuthOrchestrationOperateScope);
      if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
      const body = yield* readJsonRecord;
      if (!body) return jsonResponse({ error: "JSON inválido." }, 400);
      return dispatch(body);
    }),
  );

export const makeStudioRoutesLayer = (store: StudioStore) => {
  const layerSnapshotGet = HttpRouter.add(
    "GET",
    "/api/studio/snapshot",
    Effect.gen(function* () {
      const auth = yield* requireStudioAccess(AuthOrchestrationReadScope);
      if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
      return jsonResponse(store.getSnapshot());
    }),
  );

  const layerTasksPost = makeStudioPostRoute("/api/studio/tasks", (body) => {
    const op = getString(body, "op") ?? "create";
    if (op === "update") return handleTaskUpdate(store, body);
    if (op === "delete") return handleTaskDelete(store, getString(body, "id"));
    return handleTaskCreate(store, body);
  });

  const layerDocsPost = makeStudioPostRoute("/api/studio/docs", (body) => {
    const op = getString(body, "op") ?? "create";
    if (op === "update") return handleDocUpdate(store, body);
    if (op === "delete") return handleDocDelete(store, getString(body, "id"));
    return handleDocCreate(store, body);
  });

  const layerArtifactsPost = makeStudioPostRoute("/api/studio/artifacts", (body) => {
    const op = getString(body, "op") ?? "create";
    if (op === "update") return handleArtifactUpdate(store, body);
    if (op === "delete") return handleArtifactDelete(store, getString(body, "id"));
    return handleArtifactCreate(store, body);
  });

  const layerPersonasPost = makeStudioPostRoute("/api/studio/personas", (body) => {
    const op = getString(body, "op") ?? "create";
    if (op === "delete") return handlePersonaDelete(store, getString(body, "id"));
    return handlePersonaCreate(store, body);
  });

  const layerArtifactPreviewGet = HttpRouter.add(
    "GET",
    "/api/studio/preview/*",
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const url = requestUrl(request);
      if (Option.isNone(url)) {
        return HttpServerResponse.text("Bad Request", { status: 400 });
      }
      const rawSlug = url.value.pathname.slice("/api/studio/preview/".length).replace(/\/+$/, "");
      const slug = safeDecodeSlug(rawSlug);
      const artifact = store.getPublishedArtifactBySlug(slug);
      if (!artifact || artifact.kind === "code") {
        return HttpServerResponse.text("Mini-app não encontrado ou não publicado.", {
          status: 404,
        });
      }
      const isSvg = artifact.kind === "svg";
      const html = isSvg
        ? `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(artifact.title)}</title></head><body style="margin:0;min-height:100vh;background:#0c0c09;display:grid;place-items:center">${artifact.code}</body></html>`
        : artifact.code;
      return HttpServerResponse.text(html, {
        status: 200,
        contentType: "text/html; charset=utf-8",
        headers: {
          "Content-Security-Policy": isSvg ? STUDIO_SVG_PREVIEW_CSP : STUDIO_HTML_PREVIEW_CSP,
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        },
      });
    }),
  );

  return Layer.mergeAll(
    layerSnapshotGet,
    layerTasksPost,
    layerDocsPost,
    layerArtifactsPost,
    layerPersonasPost,
    layerArtifactPreviewGet,
  );
};

export const layerStudioRoutes = Layer.unwrap(
  Effect.gen(function* () {
    const config = yield* ServerConfig.ServerConfig;
    const path = yield* Path.Path;
    return makeStudioRoutesLayer(
      new StudioStore(path.join(config.stateDir, "visual-talks-studio.json")),
    );
  }),
);
