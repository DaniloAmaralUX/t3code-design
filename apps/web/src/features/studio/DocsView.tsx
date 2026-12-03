import { useNavigate } from "@tanstack/react-router";
import { T, useGT, Var } from "gt-react";
import {
  CheckIcon,
  EyeIcon,
  FileTextIcon,
  FolderIcon,
  HistoryIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  ShieldCheckIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { ScrollArea } from "~/components/ui/scroll-area";

import { PersonasBar } from "./PersonasBar";
import { StudioPageShell } from "./StudioPageShell";
import { buildThreadPromptUrl, useStudioSnapshot, type StudioDoc } from "./studioApi";

interface DiffLine {
  readonly id: string;
  readonly type: "add" | "del";
  readonly text: string;
}

const computeLcsLineDiff = (before: string, after: string): DiffLine[] => {
  const a = before.split("\n").slice(0, 200);
  const b = after.split("\n").slice(0, 200);
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i]![j] = dp[i + 1]![j + 1]! + 1;
      } else {
        dp[i]![j] = Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
      }
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let seq = 0;
  while (i < m || j < n) {
    if (i < m && j < n && a[i] === b[j]) {
      i += 1;
      j += 1;
    } else if (j < n && (i === m || dp[i]![j + 1]! >= dp[i + 1]![j]!)) {
      seq += 1;
      out.push({ id: `add:${seq}:${j}`, type: "add", text: b[j]! });
      j += 1;
    } else {
      seq += 1;
      out.push({ id: `del:${seq}:${i}`, type: "del", text: a[i]! });
      i += 1;
    }
  }
  return out.slice(0, 80);
};

interface MarkdownBlock {
  readonly id: string;
  readonly kind: "h1" | "h2" | "h3" | "li" | "code" | "p";
  readonly text: string;
}

const parseMarkdownBlocks = (content: string): MarkdownBlock[] => {
  const lines = content.split("\n");
  const blocks: MarkdownBlock[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let seq = 0;

  for (const rawLine of lines) {
    if (rawLine.trimStart().startsWith("```")) {
      if (inCode) {
        seq += 1;
        blocks.push({ id: `code:${seq}`, kind: "code", text: codeLines.join("\n") });
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }
    const line = rawLine.trim();
    if (!line) continue;
    seq += 1;
    if (line.startsWith("### ")) {
      blocks.push({ id: `h3:${seq}`, kind: "h3", text: line.slice(4) });
    } else if (line.startsWith("## ")) {
      blocks.push({ id: `h2:${seq}`, kind: "h2", text: line.slice(3) });
    } else if (line.startsWith("# ")) {
      blocks.push({ id: `h1:${seq}`, kind: "h1", text: line.slice(2) });
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      blocks.push({ id: `li:${seq}`, kind: "li", text: line.slice(2) });
    } else {
      blocks.push({ id: `p:${seq}`, kind: "p", text: line });
    }
  }
  if (inCode && codeLines.length > 0) {
    seq += 1;
    blocks.push({ id: `code:${seq}`, kind: "code", text: codeLines.join("\n") });
  }
  return blocks;
};

export function DocsView() {
  const gt = useGT();
  const navigate = useNavigate();
  const { snapshot, loading, error, refresh, mutate } = useStudioSnapshot();
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [draftEdit, setDraftEdit] = useState<{ key: string; content: string } | null>(null);
  const [docMode, setDocMode] = useState<"edit" | "preview">("edit");
  const [summary, setSummary] = useState("");
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newFolder, setNewFolder] = useState("Core");
  const [newCore, setNewCore] = useState(false);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string | null>("per_hilo");
  const [busy, setBusy] = useState(false);

  const docs = snapshot?.docs ?? [];
  const activeDoc: StudioDoc | null = docs.find((d) => d.id === activeDocId) ?? docs[0] ?? null;
  const activeDocKey = activeDoc ? `${activeDoc.id}:${activeDoc.version}` : "";
  const draft =
    draftEdit && activeDoc && draftEdit.key === activeDocKey
      ? draftEdit.content
      : (activeDoc?.content ?? "");
  const selectedPersona = snapshot?.personas.find((p) => p.id === selectedPersonaId) ?? null;

  const foldersMap = new Map<string, StudioDoc[]>();
  for (const doc of docs) {
    const folderName = doc.folder || "Geral";
    const group = foldersMap.get(folderName) ?? [];
    group.push(doc);
    foldersMap.set(folderName, group);
  }
  const groupedFolders = [...foldersMap.entries()];

  const docRevisions = (snapshot?.docRevisions ?? []).filter(
    (r) => activeDoc && r.docId === activeDoc.id,
  );

  const pendingProposals = (snapshot?.docProposals ?? []).filter(
    (p) => activeDoc && p.docId === activeDoc.id && p.status === "pending",
  );

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      return;
    }
    setBusy(true);
    const created = await mutate("/api/studio/docs", {
      op: "create",
      title: newTitle.trim(),
      folder: newFolder.trim() || "Geral",
      core: newCore,
    }).catch(() => null);
    setBusy(false);
    if (created) {
      setNewTitle("");
      setCreating(false);
    }
  };

  const handleSave = async (asProposal: boolean) => {
    if (!activeDoc) {
      return;
    }
    setBusy(true);
    const saved = await mutate("/api/studio/docs", {
      op: "update",
      action: "save",
      id: activeDoc.id,
      content: draft,
      summary: summary.trim() || undefined,
      asProposal,
    }).catch(() => null);
    setBusy(false);
    if (saved) {
      setDraftEdit(null);
      setSummary("");
    }
  };

  const markdownBlocks = docMode === "preview" ? parseMarkdownBlocks(draft) : [];

  return (
    <StudioPageShell
      activeSection="docs"
      icon={<FileTextIcon className="size-4 text-muted-foreground" />}
      title={<T>Docs Studio &amp; Core Docs</T>}
      breadcrumbLabel={gt("Docs Studio")}
      badge={
        <T>
          <Var>{docs.length}</Var> docs
        </T>
      }
      error={error}
      onRetry={() => void refresh()}
      toolbar={
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-md border border-border p-0.5">
              <Button
                size="xs"
                variant={docMode === "edit" ? "secondary" : "ghost"}
                onClick={() => setDocMode("edit")}
              >
                <PencilIcon className="size-3" />
                <T>Editar</T>
              </Button>
              <Button
                size="xs"
                variant={docMode === "preview" ? "secondary" : "ghost"}
                onClick={() => setDocMode("preview")}
              >
                <EyeIcon className="size-3" />
                <T>Preview</T>
              </Button>
            </div>
            <Button size="sm" onClick={() => setCreating((v) => !v)}>
              <PlusIcon className="size-3.5" />
              <T>Novo doc</T>
            </Button>
          </div>

          {snapshot ? (
            <PersonasBar
              personas={snapshot.personas}
              selectedId={selectedPersonaId}
              onSelect={setSelectedPersonaId}
              onCreate={async (input) => {
                await mutate("/api/studio/personas", { op: "create", ...input });
              }}
              onDelete={async (id) => {
                await mutate("/api/studio/personas", { op: "delete", id });
              }}
            />
          ) : null}

          {creating ? (
            <form
              onSubmit={(e) => void handleCreateDoc(e)}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3"
            >
              <Input
                aria-label={gt("Título do documento")}
                className="w-60"
                placeholder={gt("Nome (ex.: architecture.md)")}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                disabled={busy}
              />
              <Input
                aria-label={gt("Pasta do documento")}
                className="w-40"
                placeholder={gt("Pasta (ex.: Core)")}
                value={newFolder}
                onChange={(e) => setNewFolder(e.target.value)}
                disabled={busy}
              />
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <Checkbox
                  checked={newCore}
                  onCheckedChange={(checked) => setNewCore(checked === true)}
                />
                <T>Core Doc (protegido por diff)</T>
              </label>
              <Button size="sm" type="submit" disabled={busy}>
                <T>Criar</T>
              </Button>
            </form>
          ) : null}
        </>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[260px_1fr]">
        <div className="min-h-0 border-r border-border bg-card/30">
          <ScrollArea className="h-full">
            <div className="flex flex-col gap-3 p-3">
              {loading ? (
                <p className="text-xs text-muted-foreground">
                  <T>Carregando...</T>
                </p>
              ) : null}
              {groupedFolders.map(([folderName, folderDocs]) => (
                <div key={folderName} className="flex flex-col gap-1">
                  <div className="inline-flex items-center gap-1.5 px-2 text-3xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <FolderIcon className="size-3" />
                    {folderName}
                  </div>
                  {folderDocs.map((doc) => {
                    const selected = activeDoc?.id === doc.id;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => {
                          setActiveDocId(doc.id);
                          setDraftEdit(null);
                          setSummary("");
                        }}
                        className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                          selected
                            ? "bg-accent text-accent-foreground font-medium"
                            : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{doc.title}</div>
                          <div className="font-mono text-3xs opacity-70">{`v${doc.version}`}</div>
                        </div>
                        {doc.core ? (
                          <Badge size="sm" variant="warning">
                            <T>Core</T>
                          </Badge>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          {activeDoc ? (
            <div className="flex flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-foreground">{activeDoc.title}</h2>
                  <Badge variant={activeDoc.core ? "warning" : "secondary"}>
                    {activeDoc.core ? gt("Core Doc") : activeDoc.folder}
                  </Badge>
                  <span className="font-mono text-xs text-muted-foreground">
                    {`v${activeDoc.version}`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      void mutate("/api/studio/docs", {
                        op: "update",
                        action: "save",
                        id: activeDoc.id,
                        core: !activeDoc.core,
                      }).catch(() => undefined)
                    }
                  >
                    <ShieldCheckIcon className="size-3.5" />
                    {activeDoc.core ? gt("Desmarcar Core") : gt("Marcar como Core")}
                  </Button>
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      const href = buildThreadPromptUrl({
                        prompt: `Leia e trabalhe a partir do documento "${activeDoc.title}" (v${activeDoc.version}):\n\n${activeDoc.content}`,
                        persona: selectedPersona,
                      });
                      void navigate({ href });
                    }}
                  >
                    <PlayIcon className="size-3" />
                    <T>Abrir em Thread</T>
                  </Button>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={gt("Excluir documento")}
                    onClick={() =>
                      void mutate("/api/studio/docs", {
                        op: "delete",
                        id: activeDoc.id,
                      }).catch(() => undefined)
                    }
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                </div>
              </div>

              {pendingProposals.length > 0 ? (
                <div className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3">
                  <div className="text-xs font-semibold text-foreground">
                    <T>
                      Propostas pendentes de aprovação (<Var>{pendingProposals.length}</Var>)
                    </T>
                  </div>
                  {pendingProposals.map((prop) => {
                    const diffLines = computeLcsLineDiff(activeDoc.content, prop.proposedContent);
                    return (
                      <div
                        key={prop.id}
                        className="flex flex-col gap-2 rounded-md border border-border bg-card p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium">
                            {`${prop.summary} · `}
                            <span className="text-muted-foreground">{prop.author}</span>
                          </span>
                          <div className="flex gap-1.5">
                            <Button
                              size="xs"
                              onClick={() =>
                                void mutate("/api/studio/docs", {
                                  op: "update",
                                  action: "decide_proposal",
                                  proposalId: prop.id,
                                  decision: "approved",
                                }).catch(() => undefined)
                              }
                            >
                              <CheckIcon className="size-3" />
                              <T>Aprovar diff</T>
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() =>
                                void mutate("/api/studio/docs", {
                                  op: "update",
                                  action: "decide_proposal",
                                  proposalId: prop.id,
                                  decision: "rejected",
                                }).catch(() => undefined)
                              }
                            >
                              <XIcon className="size-3" />
                              <T>Rejeitar</T>
                            </Button>
                          </div>
                        </div>
                        <pre className="max-h-48 overflow-auto rounded bg-background p-2 font-mono text-2xs">
                          {diffLines.map((line) => (
                            <div
                              key={`${prop.id}:${line.id}`}
                              className={line.type === "add" ? "text-success" : "text-destructive"}
                            >
                              {`${line.type === "add" ? "+ " : "- "}${line.text}`}
                            </div>
                          ))}
                        </pre>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {docMode === "preview" ? (
                <article className="flex min-h-80 flex-col gap-2.5 rounded-lg border border-border bg-card p-5 text-sm leading-relaxed text-foreground">
                  {markdownBlocks.map((block) => {
                    if (block.kind === "h1") {
                      return (
                        <h1 key={block.id} className="text-lg font-semibold">
                          {block.text}
                        </h1>
                      );
                    }
                    if (block.kind === "h2") {
                      return (
                        <h2 key={block.id} className="mt-2 text-base font-semibold">
                          {block.text}
                        </h2>
                      );
                    }
                    if (block.kind === "h3") {
                      return (
                        <h3 key={block.id} className="mt-1 text-sm font-semibold">
                          {block.text}
                        </h3>
                      );
                    }
                    if (block.kind === "code") {
                      return (
                        <pre
                          key={block.id}
                          className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-xs"
                        >
                          <code>{block.text}</code>
                        </pre>
                      );
                    }
                    if (block.kind === "li") {
                      return (
                        <div key={block.id} className="pl-3 text-xs text-muted-foreground">
                          {`• ${block.text}`}
                        </div>
                      );
                    }
                    return (
                      <p key={block.id} className="text-xs leading-relaxed text-muted-foreground">
                        {block.text}
                      </p>
                    );
                  })}
                </article>
              ) : (
                <textarea
                  aria-label={gt("Conteúdo Markdown do documento")}
                  className="min-h-80 w-full rounded-lg border border-input bg-card p-3 font-mono text-xs leading-relaxed text-foreground outline-none focus:ring-2 focus:ring-ring focus:ring-inset"
                  value={draft}
                  onChange={(e) => setDraftEdit({ key: activeDocKey, content: e.target.value })}
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Input
                  aria-label={gt("Resumo da revisão")}
                  className="max-w-sm"
                  placeholder={gt("Resumo da alteração (opcional)...")}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  disabled={busy}
                />
                <div className="flex gap-2">
                  {activeDoc.core ? (
                    <Button
                      size="sm"
                      disabled={busy || draft === activeDoc.content}
                      onClick={() => void handleSave(true)}
                    >
                      <T>Criar Proposta (Diff)</T>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={busy || draft === activeDoc.content}
                      onClick={() => void handleSave(false)}
                    >
                      <T>
                        Salvar v<Var>{activeDoc.version + 1}</Var>
                      </T>
                    </Button>
                  )}
                </div>
              </div>

              {docRevisions.length > 0 ? (
                <div className="flex flex-col gap-2 border-t border-border pt-4">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <HistoryIcon className="size-3.5" />
                    <T>
                      Histórico de revisões (<Var>{docRevisions.length}</Var>)
                    </T>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {docRevisions.slice(0, 12).map((rev) => (
                      <div
                        key={rev.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-border bg-card/50 px-3 py-1.5 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-semibold">{`v${rev.version}`}</span>
                          {` · ${rev.summary} `}
                          <span className="text-muted-foreground">{`(${rev.author})`}</span>
                        </div>
                        {rev.version !== activeDoc.version ? (
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() =>
                              void mutate("/api/studio/docs", {
                                op: "update",
                                action: "restore",
                                id: activeDoc.id,
                                revisionId: rev.id,
                              }).catch(() => undefined)
                            }
                          >
                            <T>Restaurar</T>
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-muted-foreground">
              <T>
                Crie seu primeiro documento clicando em <strong>Novo doc</strong>.
              </T>
            </div>
          )}
        </ScrollArea>
      </div>
    </StudioPageShell>
  );
}
