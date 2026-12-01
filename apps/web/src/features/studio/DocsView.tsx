import { useNavigate } from "@tanstack/react-router";
import { T, useGT, Var } from "gt-react";
import {
  CheckIcon,
  FileTextIcon,
  HistoryIcon,
  PlayIcon,
  PlusIcon,
  ShieldCheckIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { ScrollArea } from "~/components/ui/scroll-area";
import { SidebarInset } from "~/components/ui/sidebar";

import { buildThreadPromptUrl, useStudioSnapshot, type StudioDoc } from "./studioApi";

interface DiffLine {
  readonly id: string;
  readonly type: "add" | "del";
  readonly text: string;
}

const computeSimpleLineDiff = (before: string, after: string): DiffLine[] => {
  const prevLines = before.split("\n");
  const nextLines = after.split("\n");
  const prevSet = new Set(prevLines);
  const nextSet = new Set(nextLines);
  const removed: DiffLine[] = prevLines
    .filter((l) => !nextSet.has(l))
    .map((l, idx) => ({ id: `del:${idx}:${l}`, type: "del", text: l }));
  const added: DiffLine[] = nextLines
    .filter((l) => !prevSet.has(l))
    .map((l, idx) => ({ id: `add:${idx}:${l}`, type: "add", text: l }));
  return [...removed, ...added].slice(0, 60);
};

export function DocsView() {
  const gt = useGT();
  const navigate = useNavigate();
  const { snapshot, loading, error, mutate } = useStudioSnapshot();
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [draftEdit, setDraftEdit] = useState<{ key: string; content: string } | null>(null);
  const [summary, setSummary] = useState("");
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newFolder, setNewFolder] = useState("Core");
  const [newCore, setNewCore] = useState(false);
  const [busy, setBusy] = useState(false);

  const docs = snapshot?.docs ?? [];
  const activeDoc: StudioDoc | null = docs.find((d) => d.id === activeDocId) ?? docs[0] ?? null;
  const activeDocKey = activeDoc ? `${activeDoc.id}:${activeDoc.version}` : "";
  const draft =
    draftEdit && activeDoc && draftEdit.key === activeDocKey
      ? draftEdit.content
      : (activeDoc?.content ?? "");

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
    try {
      await mutate("/api/studio/docs", "POST", {
        title: newTitle.trim(),
        folder: newFolder.trim() || "Geral",
        core: newCore,
      });
      setNewTitle("");
      setCreating(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (asProposal: boolean) => {
    if (!activeDoc) {
      return;
    }
    setBusy(true);
    try {
      await mutate("/api/studio/docs", "PATCH", {
        action: "save",
        id: activeDoc.id,
        content: draft,
        summary: summary.trim() || undefined,
        asProposal,
      });
      setDraftEdit(null);
      setSummary("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SidebarInset className="flex h-dvh min-h-0 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div className="flex items-center gap-2.5">
          <FileTextIcon className="size-4 text-muted-foreground" />
          <h1 className="text-sm font-semibold text-foreground">
            <T>Docs Studio &amp; Core Docs</T>
          </h1>
          <Badge variant="secondary">
            <T>
              <Var>{docs.length}</Var> docs
            </T>
          </Badge>
        </div>
        <Button size="sm" onClick={() => setCreating((v) => !v)}>
          <PlusIcon className="size-3.5" />
          <T>Novo doc</T>
        </Button>
      </header>

      {creating && (
        <form
          onSubmit={(e) => void handleCreateDoc(e)}
          className="flex flex-wrap items-center gap-2 border-b border-border bg-card/60 px-5 py-3"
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
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={newCore}
              onChange={(e) => setNewCore(e.target.checked)}
            />
            <T>Core Doc (protegido por diff)</T>
          </label>
          <Button size="sm" type="submit" disabled={busy}>
            <T>Criar</T>
          </Button>
        </form>
      )}

      {error && (
        <div className="mx-5 mt-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-foreground">
          {error}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[260px_1fr]">
        <div className="min-h-0 border-r border-border bg-card/30">
          <ScrollArea className="h-full">
            <div className="flex flex-col gap-1 p-3">
              {loading && (
                <p className="text-xs text-muted-foreground">
                  <T>Carregando...</T>
                </p>
              )}
              {docs.map((doc) => {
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
                      <div className="font-mono text-3xs opacity-70">
                        {`${doc.folder} · v${doc.version}`}
                      </div>
                    </div>
                    {doc.core && (
                      <Badge size="sm" variant="warning">
                        <T>Core</T>
                      </Badge>
                    )}
                  </button>
                );
              })}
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
                      void mutate("/api/studio/docs", "PATCH", {
                        action: "save",
                        id: activeDoc.id,
                        core: !activeDoc.core,
                      })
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
                      void mutate(
                        `/api/studio/docs?id=${encodeURIComponent(activeDoc.id)}`,
                        "DELETE",
                      )
                    }
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                </div>
              </div>

              {pendingProposals.length > 0 && (
                <div className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3">
                  <div className="text-xs font-semibold text-foreground">
                    <T>
                      Propostas pendentes de aprovação (<Var>{pendingProposals.length}</Var>)
                    </T>
                  </div>
                  {pendingProposals.map((prop) => {
                    const diffLines = computeSimpleLineDiff(
                      activeDoc.content,
                      prop.proposedContent,
                    );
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
                                void mutate("/api/studio/docs", "PATCH", {
                                  action: "decide_proposal",
                                  proposalId: prop.id,
                                  decision: "approved",
                                })
                              }
                            >
                              <CheckIcon className="size-3" />
                              <T>Aprovar diff</T>
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() =>
                                void mutate("/api/studio/docs", "PATCH", {
                                  action: "decide_proposal",
                                  proposalId: prop.id,
                                  decision: "rejected",
                                })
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
              )}

              <textarea
                aria-label={gt("Conteúdo Markdown do documento")}
                className="min-h-80 w-full rounded-lg border border-input bg-card p-3 font-mono text-xs leading-relaxed text-foreground outline-none focus:ring-2 focus:ring-ring focus:ring-inset"
                value={draft}
                onChange={(e) => setDraftEdit({ key: activeDocKey, content: e.target.value })}
              />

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
                  {activeDoc.core && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy || draft === activeDoc.content}
                      onClick={() => void handleSave(true)}
                    >
                      <T>Criar Proposta (Diff)</T>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    disabled={busy || draft === activeDoc.content}
                    onClick={() => void handleSave(false)}
                  >
                    <T>
                      Salvar v<Var>{activeDoc.version + 1}</Var>
                    </T>
                  </Button>
                </div>
              </div>

              {docRevisions.length > 0 && (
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
                        {rev.version !== activeDoc.version && (
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() =>
                              void mutate("/api/studio/docs", "PATCH", {
                                action: "restore",
                                id: activeDoc.id,
                                revisionId: rev.id,
                              })
                            }
                          >
                            <T>Restaurar</T>
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
    </SidebarInset>
  );
}
