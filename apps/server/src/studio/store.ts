// @effect-diagnostics nodeBuiltinImport:off -- local single-user JSON snapshot store uses synchronous node builtins isolated from SQLite
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import * as DateTime from "effect/DateTime";

const nowIso = (): string => DateTime.formatIso(DateTime.nowUnsafe());

export type StudioTaskStatus = "Backlog" | "Doing" | "Review" | "Done";
export type StudioTaskPriority = "urgent" | "high" | "medium" | "low";
export type StudioArtifactKind = "html" | "svg" | "code";
type StudioDocProposalStatus = "pending" | "approved" | "rejected";

interface StudioTask {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly description: string;
  readonly status: StudioTaskStatus;
  readonly priority: StudioTaskPriority;
  readonly labels: string[];
  readonly assignee: string;
  readonly epic: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

interface StudioDocRevision {
  readonly id: string;
  readonly docId: string;
  readonly version: number;
  readonly content: string;
  readonly summary: string;
  readonly author: string;
  readonly createdAt: string;
}

interface StudioDocProposal {
  readonly id: string;
  readonly docId: string;
  readonly title: string;
  readonly summary: string;
  readonly proposedContent: string;
  readonly author: string;
  readonly status: StudioDocProposalStatus;
  readonly createdAt: string;
  readonly decidedAt: string | null;
}

interface StudioDoc {
  readonly id: string;
  readonly title: string;
  readonly folder: string;
  readonly content: string;
  readonly core: boolean;
  readonly version: number;
  readonly updatedBy: string;
  readonly updatedAt: string;
}

interface StudioArtifactRevision {
  readonly id: string;
  readonly artifactId: string;
  readonly version: number;
  readonly title: string;
  readonly code: string;
  readonly createdBy: string;
  readonly createdAt: string;
}

interface StudioArtifact {
  readonly id: string;
  readonly title: string;
  readonly kind: StudioArtifactKind;
  readonly code: string;
  readonly version: number;
  readonly slug: string;
  readonly published: boolean;
  readonly updatedAt: string;
}

interface StudioPersona {
  readonly id: string;
  readonly handle: string;
  readonly name: string;
  readonly role: string;
  readonly instructions: string;
  readonly accent: string;
}

interface StudioSnapshot {
  readonly taskCounter: number;
  readonly tasks: StudioTask[];
  readonly docs: StudioDoc[];
  readonly docRevisions: StudioDocRevision[];
  readonly docProposals: StudioDocProposal[];
  readonly artifacts: StudioArtifact[];
  readonly artifactRevisions: StudioArtifactRevision[];
  readonly personas: StudioPersona[];
}

const createId = (prefix: string): string =>
  `${prefix}_${NodeCrypto.randomBytes(6).toString("hex")}`;

const slugifyStudio = (raw: string, fallback = "mini-app"): string => {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || fallback;
};

const defaultStudioPath = (): string => {
  const baseDir = process.env.T3CODE_HOME?.trim() || NodePath.join(NodeOS.homedir(), ".t3");
  return NodePath.join(baseDir, "visual-talks-studio.json");
};

const createSeedSnapshot = (): StudioSnapshot => {
  const now = nowIso();
  const docId = "doc_architecture_seed";
  const artId = "art_welcome_seed";
  const welcomeHtml = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0c0c09; color: #fbfbf9; font-family: system-ui, sans-serif; }
    .card { padding: 24px 28px; border-radius: 14px; background: #1d1d16; border: 1px solid rgba(255,255,255,0.1); max-width: 340px; }
    .pill { display: inline-block; font-size: 11px; padding: 3px 9px; border-radius: 999px; background: #2b2b22; color: #7ee2b0; margin-bottom: 10px; }
    h1 { margin: 0 0 8px; font-size: 18px; }
    p { margin: 0; font-size: 13px; color: #abab9c; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <span class="pill">Visual Talks Studio · Local</span>
    <h1>Canvas pronto no T3 Code</h1>
    <p>Edite o código, teste em Full ou 390px e navegue pelas versões sem sair do T3 Code Desktop.</p>
  </div>
</body>
</html>`;

  return {
    taskCounter: 2,
    tasks: [
      {
        id: "tsk_seed_1",
        code: "TSK-1",
        title: "Testar fluxo Kanban → Executar como Thread no T3 Code",
        description:
          "Clique em 'Executar como Thread' para abrir uma thread real do T3 Code já preenchida com o contexto desta task e da persona selecionada.",
        status: "Doing",
        priority: "high",
        labels: ["studio", "workflow"],
        assignee: "@hilo",
        epic: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "tsk_seed_2",
        code: "TSK-2",
        title: "Revisar Core Doc de arquitetura e testar aprovação de diff",
        description:
          "Abra o Docs Studio, crie uma proposta de edição no Core Doc e aprove ou rejeite o diff.",
        status: "Backlog",
        priority: "medium",
        labels: ["docs", "core"],
        assignee: "@mira",
        epic: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    docs: [
      {
        id: docId,
        title: "design-system.md",
        folder: "Core",
        content:
          "# Design System & Convenções\n\nEste documento está marcado como **Core Doc**.\n\n- Edições propostas passam por revisão com diff antes de sobrescrever o conteúdo principal.\n- Use o botão **Restaurar** no histórico para voltar a qualquer revisão anterior.\n",
        core: true,
        version: 1,
        updatedBy: "Danilo",
        updatedAt: now,
      },
    ],
    docRevisions: [
      {
        id: "drev_seed_1",
        docId,
        version: 1,
        content:
          "# Design System & Convenções\n\nEste documento está marcado como **Core Doc**.\n\n- Edições propostas passam por revisão com diff antes de sobrescrever o conteúdo principal.\n- Use o botão **Restaurar** no histórico para voltar a qualquer revisão anterior.\n",
        summary: "Versão inicial",
        author: "Danilo",
        createdAt: now,
      },
    ],
    docProposals: [],
    artifacts: [
      {
        id: artId,
        title: "Welcome Card · Studio",
        kind: "html",
        code: welcomeHtml,
        version: 1,
        slug: "welcome-card-studio",
        published: true,
        updatedAt: now,
      },
    ],
    artifactRevisions: [
      {
        id: "arev_seed_1",
        artifactId: artId,
        version: 1,
        title: "Welcome Card · Studio",
        code: welcomeHtml,
        createdBy: "Danilo",
        createdAt: now,
      },
    ],
    personas: [
      {
        id: "per_hilo",
        handle: "hilo",
        name: "Hilo",
        role: "Staff Engineer & Arquitetura",
        instructions:
          "Atue como Staff Engineer focado em módulos profundos, tipagem estrita, testes automatizados e mudanças cirúrgicas sem efeitos colaterais.",
        accent: "#4cb782",
      },
      {
        id: "per_mira",
        handle: "mira",
        name: "Mira",
        role: "Design Engineer & UI Craft",
        instructions:
          "Atue como Design Engineer focada em hierarquia visual, micro-interações táteis, acessibilidade (WCAG) e consistência com o Design System do projeto.",
        accent: "#ae84f2",
      },
    ],
  };
};

export class StudioStore {
  private readonly filePath: string;

  constructor(filePath: string = defaultStudioPath()) {
    this.filePath = filePath;
  }

  private read(): StudioSnapshot {
    if (!NodeFS.existsSync(this.filePath)) {
      const seed = createSeedSnapshot();
      this.write(seed);
      return seed;
    }
    const raw = NodeFS.readFileSync(this.filePath, "utf8");
    let parsed: Partial<StudioSnapshot>;
    try {
      parsed = JSON.parse(raw) as Partial<StudioSnapshot>;
    } catch {
      // Preserve corrupted file instead of silently wiping user data.
      const backupPath = `${this.filePath}.corrupt.${DateTime.toEpochMillis(DateTime.nowUnsafe())}.bak`;
      try {
        NodeFS.copyFileSync(this.filePath, backupPath);
      } catch {
        // Best-effort backup before reseeding.
      }
      const seed = createSeedSnapshot();
      this.write(seed);
      return seed;
    }
    const fallback = createSeedSnapshot();
    return {
      taskCounter:
        typeof parsed.taskCounter === "number" ? parsed.taskCounter : fallback.taskCounter,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : fallback.tasks,
      docs: Array.isArray(parsed.docs) ? parsed.docs : fallback.docs,
      docRevisions: Array.isArray(parsed.docRevisions)
        ? parsed.docRevisions
        : fallback.docRevisions,
      docProposals: Array.isArray(parsed.docProposals)
        ? parsed.docProposals
        : fallback.docProposals,
      artifacts: Array.isArray(parsed.artifacts) ? parsed.artifacts : fallback.artifacts,
      artifactRevisions: Array.isArray(parsed.artifactRevisions)
        ? parsed.artifactRevisions
        : fallback.artifactRevisions,
      personas: Array.isArray(parsed.personas) ? parsed.personas : fallback.personas,
    };
  }

  private write(snapshot: StudioSnapshot): void {
    const dir = NodePath.dirname(this.filePath);
    NodeFS.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.${NodeCrypto.randomBytes(4).toString("hex")}.tmp`;
    NodeFS.writeFileSync(tmp, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
    try {
      NodeFS.renameSync(tmp, this.filePath);
    } catch {
      NodeFS.copyFileSync(tmp, this.filePath);
      NodeFS.rmSync(tmp, { force: true });
    }
  }

  getSnapshot(): StudioSnapshot {
    return this.read();
  }

  createTask(input: {
    title: string;
    description?: string | undefined;
    status?: StudioTaskStatus | undefined;
    priority?: StudioTaskPriority | undefined;
    labels?: string[] | undefined;
    assignee?: string | undefined;
    epic?: boolean | undefined;
  }): StudioTask {
    const snap = this.read();
    const nextNum = snap.taskCounter + 1;
    const now = nowIso();
    const task: StudioTask = {
      id: createId("tsk"),
      code: `TSK-${nextNum}`,
      title: input.title.trim(),
      description: (input.description ?? "").trim(),
      status: input.status ?? "Backlog",
      priority: input.priority ?? "medium",
      labels: (input.labels ?? []).map((l) => l.trim()).filter(Boolean),
      assignee: (input.assignee ?? "Danilo").trim() || "Danilo",
      epic: Boolean(input.epic),
      createdAt: now,
      updatedAt: now,
    };
    this.write({
      ...snap,
      taskCounter: nextNum,
      tasks: [task, ...snap.tasks],
    });
    return task;
  }

  updateTask(
    id: string,
    patch: {
      title?: string | undefined;
      description?: string | undefined;
      status?: StudioTaskStatus | undefined;
      priority?: StudioTaskPriority | undefined;
      labels?: string[] | undefined;
      assignee?: string | undefined;
      epic?: boolean | undefined;
    },
  ): StudioTask | null {
    const snap = this.read();
    let updated: StudioTask | null = null;
    const nextTasks = snap.tasks.map((task) => {
      if (task.id !== id) {
        return task;
      }
      updated = {
        ...task,
        ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
        ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
        ...(patch.labels !== undefined ? { labels: patch.labels } : {}),
        ...(patch.assignee !== undefined ? { assignee: patch.assignee.trim() } : {}),
        ...(patch.epic !== undefined ? { epic: patch.epic } : {}),
        updatedAt: nowIso(),
      };
      return updated;
    });
    if (!updated) {
      return null;
    }
    this.write({ ...snap, tasks: nextTasks });
    return updated;
  }

  deleteTask(id: string): boolean {
    const snap = this.read();
    const filtered = snap.tasks.filter((t) => t.id !== id);
    if (filtered.length === snap.tasks.length) {
      return false;
    }
    this.write({ ...snap, tasks: filtered });
    return true;
  }

  createDoc(input: {
    title: string;
    folder?: string | undefined;
    content?: string | undefined;
    core?: boolean | undefined;
    author?: string | undefined;
  }): StudioDoc {
    const snap = this.read();
    const now = nowIso();
    const author = (input.author ?? "Danilo").trim() || "Danilo";
    const content = input.content ?? `# ${input.title.trim()}\n`;
    const doc: StudioDoc = {
      id: createId("doc"),
      title: input.title.trim(),
      folder: (input.folder ?? "Geral").trim() || "Geral",
      content,
      core: Boolean(input.core),
      version: 1,
      updatedBy: author,
      updatedAt: now,
    };
    const rev: StudioDocRevision = {
      id: createId("drev"),
      docId: doc.id,
      version: 1,
      content,
      summary: "Criação do documento",
      author,
      createdAt: now,
    };
    this.write({
      ...snap,
      docs: [doc, ...snap.docs],
      docRevisions: [rev, ...snap.docRevisions],
    });
    return doc;
  }

  saveDoc(input: {
    id: string;
    title?: string | undefined;
    folder?: string | undefined;
    content?: string | undefined;
    core?: boolean | undefined;
    summary?: string | undefined;
    author?: string | undefined;
    asProposal?: boolean | undefined;
  }): { doc: StudioDoc | null; proposal: StudioDocProposal | null } {
    const snap = this.read();
    const existing = snap.docs.find((d) => d.id === input.id);
    if (!existing) {
      return { doc: null, proposal: null };
    }
    const now = nowIso();
    const author = (input.author ?? "Danilo").trim() || "Danilo";

    if (
      existing.core &&
      input.asProposal &&
      input.content !== undefined &&
      input.content !== existing.content
    ) {
      const proposal: StudioDocProposal = {
        id: createId("dprop"),
        docId: existing.id,
        title: input.title?.trim() || existing.title,
        summary: input.summary?.trim() || "Proposta de alteração em Core Doc",
        proposedContent: input.content,
        author,
        status: "pending",
        createdAt: now,
        decidedAt: null,
      };
      this.write({
        ...snap,
        docProposals: [proposal, ...snap.docProposals],
      });
      return { doc: existing, proposal };
    }

    const contentChanged = input.content !== undefined && input.content !== existing.content;
    const nextVersion = contentChanged ? existing.version + 1 : existing.version;
    const nextContent = input.content ?? existing.content;
    const updatedDoc: StudioDoc = {
      ...existing,
      title: input.title?.trim() || existing.title,
      folder: input.folder?.trim() || existing.folder,
      content: nextContent,
      core: input.core ?? existing.core,
      version: nextVersion,
      updatedBy: author,
      updatedAt: now,
    };

    const nextRevisions = contentChanged
      ? [
          {
            id: createId("drev"),
            docId: existing.id,
            version: nextVersion,
            content: nextContent,
            summary: input.summary?.trim() || `Edição v${nextVersion}`,
            author,
            createdAt: now,
          },
          ...snap.docRevisions,
        ]
      : snap.docRevisions;

    this.write({
      ...snap,
      docs: snap.docs.map((d) => (d.id === existing.id ? updatedDoc : d)),
      docRevisions: nextRevisions,
    });
    return { doc: updatedDoc, proposal: null };
  }

  restoreDocRevision(docId: string, revisionId: string): StudioDoc | null {
    const snap = this.read();
    const doc = snap.docs.find((d) => d.id === docId);
    const rev = snap.docRevisions.find((r) => r.id === revisionId && r.docId === docId);
    if (!(doc && rev)) {
      return null;
    }
    const result = this.saveDoc({
      id: docId,
      content: rev.content,
      summary: `Restaurado da revisão v${rev.version}`,
      author: "Danilo",
      asProposal: false,
    });
    return result.doc;
  }

  decideDocProposal(
    proposalId: string,
    decision: "approved" | "rejected",
  ): { proposal: StudioDocProposal | null; doc: StudioDoc | null } {
    const snap = this.read();
    const existing = snap.docProposals.find((p) => p.id === proposalId);
    if (!existing || existing.status !== "pending") {
      return { proposal: null, doc: null };
    }
    const targetDoc = snap.docs.find((d) => d.id === existing.docId) ?? null;
    if (decision === "approved" && !targetDoc) {
      return { proposal: null, doc: null };
    }
    const now = nowIso();
    const decided: StudioDocProposal = {
      ...existing,
      status: decision,
      decidedAt: now,
    };
    const nextProposals = snap.docProposals.map((p) => (p.id === proposalId ? decided : p));

    if (decision === "approved" && targetDoc) {
      const nextVersion = targetDoc.version + 1;
      const updatedDoc: StudioDoc = {
        ...targetDoc,
        content: existing.proposedContent,
        version: nextVersion,
        updatedBy: existing.author,
        updatedAt: now,
      };
      const revision: StudioDocRevision = {
        id: createId("drev"),
        docId: targetDoc.id,
        version: nextVersion,
        content: existing.proposedContent,
        summary: `Proposta aprovada: ${existing.summary}`,
        author: existing.author,
        createdAt: now,
      };
      this.write({
        ...snap,
        docs: snap.docs.map((d) => (d.id === targetDoc.id ? updatedDoc : d)),
        docRevisions: [revision, ...snap.docRevisions],
        docProposals: nextProposals,
      });
      return { proposal: decided, doc: updatedDoc };
    }

    this.write({ ...snap, docProposals: nextProposals });
    return {
      proposal: decided,
      doc: targetDoc,
    };
  }

  deleteDoc(id: string): boolean {
    const snap = this.read();
    const filtered = snap.docs.filter((d) => d.id !== id);
    if (filtered.length === snap.docs.length) {
      return false;
    }
    this.write({
      ...snap,
      docs: filtered,
      docRevisions: snap.docRevisions.filter((r) => r.docId !== id),
      docProposals: snap.docProposals.filter((p) => p.docId !== id),
    });
    return true;
  }

  createArtifact(input: {
    title: string;
    kind: StudioArtifactKind;
    code: string;
    author?: string | undefined;
  }): StudioArtifact {
    const snap = this.read();
    const now = nowIso();
    const baseSlug = slugifyStudio(input.title, "artifact");
    const slugTaken = snap.artifacts.some((a) => a.slug === baseSlug);
    const slug = slugTaken ? `${baseSlug}-${NodeCrypto.randomBytes(2).toString("hex")}` : baseSlug;
    const artifact: StudioArtifact = {
      id: createId("art"),
      title: input.title.trim(),
      kind: input.kind,
      code: input.code,
      version: 1,
      slug,
      published: false,
      updatedAt: now,
    };
    const rev: StudioArtifactRevision = {
      id: createId("arev"),
      artifactId: artifact.id,
      version: 1,
      title: artifact.title,
      code: artifact.code,
      createdBy: (input.author ?? "Danilo").trim() || "Danilo",
      createdAt: now,
    };
    this.write({
      ...snap,
      artifacts: [artifact, ...snap.artifacts],
      artifactRevisions: [rev, ...snap.artifactRevisions],
    });
    return artifact;
  }

  updateArtifact(input: {
    id: string;
    action: "update_code" | "use_version" | "publish" | "unpublish";
    code?: string | undefined;
    title?: string | undefined;
    version?: number | undefined;
    author?: string | undefined;
  }): StudioArtifact | null {
    const snap = this.read();
    const existing = snap.artifacts.find((a) => a.id === input.id);
    if (!existing) {
      return null;
    }
    const now = nowIso();
    const author = (input.author ?? "Danilo").trim() || "Danilo";

    if (input.action === "publish" || input.action === "unpublish") {
      if (input.action === "publish" && existing.kind === "code") {
        return null;
      }
      const updated: StudioArtifact = {
        ...existing,
        published: input.action === "publish",
        updatedAt: now,
      };
      this.write({
        ...snap,
        artifacts: snap.artifacts.map((a) => (a.id === existing.id ? updated : a)),
      });
      return updated;
    }

    if (input.action === "use_version") {
      const target = snap.artifactRevisions.find(
        (r) => r.artifactId === existing.id && r.version === input.version,
      );
      if (!target) {
        return null;
      }
      const nextVersion = existing.version + 1;
      const updated: StudioArtifact = {
        ...existing,
        code: target.code,
        version: nextVersion,
        updatedAt: now,
      };
      const rev: StudioArtifactRevision = {
        id: createId("arev"),
        artifactId: existing.id,
        version: nextVersion,
        title: `${existing.title} (restaurado de v${target.version})`,
        code: target.code,
        createdBy: author,
        createdAt: now,
      };
      this.write({
        ...snap,
        artifacts: snap.artifacts.map((a) => (a.id === existing.id ? updated : a)),
        artifactRevisions: [rev, ...snap.artifactRevisions],
      });
      return updated;
    }

    if (input.code === undefined) {
      return null;
    }
    const nextVersion = existing.version + 1;
    const nextTitle = input.title?.trim() || existing.title;
    const updated: StudioArtifact = {
      ...existing,
      title: nextTitle,
      code: input.code,
      version: nextVersion,
      updatedAt: now,
    };
    const rev: StudioArtifactRevision = {
      id: createId("arev"),
      artifactId: existing.id,
      version: nextVersion,
      title: nextTitle,
      code: input.code,
      createdBy: author,
      createdAt: now,
    };
    this.write({
      ...snap,
      artifacts: snap.artifacts.map((a) => (a.id === existing.id ? updated : a)),
      artifactRevisions: [rev, ...snap.artifactRevisions],
    });
    return updated;
  }

  getPublishedArtifactBySlug(slug: string): StudioArtifact | null {
    const clean = slug.trim().toLowerCase();
    const snap = this.read();
    return snap.artifacts.find((a) => a.slug === clean && a.published) ?? null;
  }

  deleteArtifact(id: string): boolean {
    const snap = this.read();
    const filtered = snap.artifacts.filter((a) => a.id !== id);
    if (filtered.length === snap.artifacts.length) {
      return false;
    }
    this.write({
      ...snap,
      artifacts: filtered,
      artifactRevisions: snap.artifactRevisions.filter((r) => r.artifactId !== id),
    });
    return true;
  }

  createPersona(input: {
    handle: string;
    name: string;
    role?: string | undefined;
    instructions: string;
    accent?: string | undefined;
  }): StudioPersona {
    const snap = this.read();
    const persona: StudioPersona = {
      id: createId("per"),
      handle: slugifyStudio(input.handle, "agent"),
      name: input.name.trim(),
      role: (input.role ?? "Especialista").trim() || "Especialista",
      instructions: input.instructions.trim(),
      accent: input.accent?.trim() || "#4cb782",
    };
    this.write({
      ...snap,
      personas: [...snap.personas, persona],
    });
    return persona;
  }

  deletePersona(id: string): boolean {
    const snap = this.read();
    const filtered = snap.personas.filter((p) => p.id !== id);
    if (filtered.length === snap.personas.length) {
      return false;
    }
    this.write({ ...snap, personas: filtered });
    return true;
  }
}
