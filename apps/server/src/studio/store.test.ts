// @effect-diagnostics nodeBuiltinImport:off -- unit test creates isolated temporary directories with node builtins
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { afterEach, describe, expect, it } from "vite-plus/test";

import { StudioStore } from "./store.ts";

const tempDirs: string[] = [];

const makeStore = (): StudioStore => {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3-studio-test-"));
  tempDirs.push(dir);
  return new StudioStore(NodePath.join(dir, "studio.json"));
};

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && NodeFS.existsSync(dir)) {
      NodeFS.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("StudioStore (local Visual Talks plugin for T3 Code)", () => {
  it("seeds initial snapshot and supports task CRUD with sequential TSK codes", () => {
    const store = makeStore();
    const initial = store.getSnapshot();
    expect(initial.tasks.length).toBeGreaterThanOrEqual(2);
    expect(initial.personas.map((p) => p.handle)).toContain("hilo");

    const created = store.createTask({
      title: "Implementar botão de export",
      priority: "urgent",
      assignee: "@mira",
      labels: ["ui"],
    });
    expect(created.code).toBe("TSK-3");
    expect(created.status).toBe("Backlog");

    const moved = store.updateTask(created.id, { status: "Doing" });
    expect(moved?.status).toBe("Doing");

    expect(store.deleteTask(created.id)).toBe(true);
    expect(store.getSnapshot().tasks.some((t) => t.id === created.id)).toBe(false);
  });

  it("enforces Core Doc diff proposals and supports revision restore", () => {
    const store = makeStore();
    const doc = store.createDoc({
      title: "architecture.md",
      folder: "Core",
      content: "# v1",
      core: true,
    });

    const proposed = store.saveDoc({
      id: doc.id,
      content: "# v2 proposed",
      summary: "Atualizar camada de persistência",
      asProposal: true,
    });
    expect(proposed.proposal?.status).toBe("pending");
    expect(store.getSnapshot().docs.find((d) => d.id === doc.id)?.content).toBe("# v1");

    const decided = store.decideDocProposal(proposed.proposal!.id, "approved");
    expect(decided.proposal?.status).toBe("approved");
    expect(decided.doc?.content).toBe("# v2 proposed");
    expect(decided.doc?.version).toBe(2);

    const v1Rev = store
      .getSnapshot()
      .docRevisions.find((r) => r.docId === doc.id && r.version === 1);
    const restored = store.restoreDocRevision(doc.id, v1Rev!.id);
    expect(restored?.content).toBe("# v1");
    expect(restored?.version).toBe(3);
  });

  it("keeps artifact versions monotonic on restore and supports local publish toggle", () => {
    const store = makeStore();
    const art = store.createArtifact({
      title: "Checkout Sheet",
      kind: "html",
      code: "<h1>v1</h1>",
    });
    expect(art.version).toBe(1);

    const v2 = store.updateArtifact({
      id: art.id,
      action: "update_code",
      code: "<h1>v2</h1>",
    });
    expect(v2?.version).toBe(2);

    const v3 = store.updateArtifact({
      id: art.id,
      action: "use_version",
      version: 1,
    });
    expect(v3?.version).toBe(3);
    expect(v3?.code).toBe("<h1>v1</h1>");

    store.updateArtifact({ id: art.id, action: "publish" });
    expect(store.getPublishedArtifactBySlug(art.slug)?.id).toBe(art.id);

    store.updateArtifact({ id: art.id, action: "unpublish" });
    expect(store.getPublishedArtifactBySlug(art.slug)).toBeNull();
  });
});
