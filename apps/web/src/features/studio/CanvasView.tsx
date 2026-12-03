import { msg, T, useGT, useMessages, Var } from "gt-react";
import {
  Code2Icon,
  ExternalLinkIcon,
  EyeIcon,
  GlobeIcon,
  LayersIcon,
  MonitorIcon,
  PlusIcon,
  SmartphoneIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { ScrollArea } from "~/components/ui/scroll-area";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";

import { StudioPageShell } from "./StudioPageShell";
import {
  resolveStudioPreviewUrl,
  useStudioSnapshot,
  type StudioArtifact,
  type StudioArtifactKind,
} from "./studioApi";

const ARTIFACT_KINDS: readonly StudioArtifactKind[] = ["html", "svg", "code"];

const KIND_LABELS = {
  html: msg("HTML Interativo"),
  svg: msg("SVG Vetorial"),
  code: msg("Snippet de Código"),
};

const SANDBOX_CSP_META =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none';\">";

const buildSandboxedDoc = (kind: StudioArtifactKind, code: string): string => {
  if (kind === "svg") {
    return `<!doctype html><html><head><meta charset="utf-8">${SANDBOX_CSP_META}</head><body style="margin:0;min-height:100vh;background:#0c0c09;display:grid;place-items:center">${code}</body></html>`;
  }
  if (/<head[^>]*>/i.test(code)) {
    return code.replace(/<head[^>]*>/i, (match) => `${match}\n${SANDBOX_CSP_META}`);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${SANDBOX_CSP_META}</head><body>${code}</body></html>`;
};

export function CanvasView() {
  const gt = useGT();
  const m = useMessages();
  const { snapshot, error, refresh, mutate } = useStudioSnapshot();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mode, setMode] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<"full" | "mobile">("full");
  const [codeEdit, setCodeEdit] = useState<{ key: string; code: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newKind, setNewKind] = useState<StudioArtifactKind>("html");
  const [busy, setBusy] = useState(false);

  const artifacts = snapshot?.artifacts ?? [];
  const current: StudioArtifact | null =
    artifacts.find((a) => a.id === activeId) ?? artifacts[0] ?? null;
  const currentKey = current ? `${current.id}:${current.version}` : "";
  const codeDraft =
    codeEdit && current && codeEdit.key === currentKey ? codeEdit.code : (current?.code ?? "");

  const revisions = (snapshot?.artifactRevisions ?? []).filter(
    (r) => current && r.artifactId === current.id,
  );

  const previewHref =
    current?.published && current.kind !== "code" ? resolveStudioPreviewUrl(current.slug) : null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      return;
    }
    setBusy(true);
    const starter =
      newKind === "svg"
        ? `<svg width="240" height="140" viewBox="0 0 240 140" xmlns="http://www.w3.org/2000/svg"><rect width="240" height="140" rx="16" fill="#1d1d16"/><text x="120" y="76" text-anchor="middle" fill="#fbfbf9" font-family="sans-serif" font-size="16">${newTitle.trim()}</text></svg>`
        : `<!doctype html><html><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0c09;color:#fbfbf9;font-family:system-ui"><h1>${newTitle.trim()}</h1></body></html>`;
    const created = await mutate("/api/studio/artifacts", {
      op: "create",
      title: newTitle.trim(),
      kind: newKind,
      code: starter,
    }).catch(() => null);
    setBusy(false);
    if (created) {
      setNewTitle("");
      setCreating(false);
      setMode("preview");
    }
  };

  return (
    <StudioPageShell
      activeSection="canvas"
      icon={<LayersIcon className="size-4 text-muted-foreground" />}
      title={<T>Canvas &amp; Mini-Apps</T>}
      breadcrumbLabel={gt("Canvas & Mini-Apps")}
      badge={artifacts.length}
      error={error}
      onRetry={() => void refresh()}
      toolbar={
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {current ? (
                <>
                  <div className="inline-flex rounded-md border border-border p-0.5">
                    <Button
                      size="xs"
                      variant={mode === "preview" ? "secondary" : "ghost"}
                      onClick={() => setMode("preview")}
                    >
                      <EyeIcon className="size-3" />
                      <T>Preview</T>
                    </Button>
                    <Button
                      size="xs"
                      variant={mode === "code" ? "secondary" : "ghost"}
                      onClick={() => setMode("code")}
                    >
                      <Code2Icon className="size-3" />
                      <T>Código</T>
                    </Button>
                  </div>

                  {mode === "preview" ? (
                    <div className="inline-flex rounded-md border border-border p-0.5">
                      <Button
                        size="xs"
                        variant={device === "full" ? "secondary" : "ghost"}
                        onClick={() => setDevice("full")}
                      >
                        <MonitorIcon className="size-3" />
                        <T>Full</T>
                      </Button>
                      <Button
                        size="xs"
                        variant={device === "mobile" ? "secondary" : "ghost"}
                        onClick={() => setDevice("mobile")}
                      >
                        <SmartphoneIcon className="size-3" />
                        <T>Mobile</T>
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>

            <Button size="sm" onClick={() => setCreating((v) => !v)}>
              <PlusIcon className="size-3.5" />
              <T>Novo Artifact</T>
            </Button>
          </div>

          {creating ? (
            <form
              onSubmit={(e) => void handleCreate(e)}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3"
            >
              <Input
                aria-label={gt("Título do Artifact")}
                className="w-64"
                placeholder={gt("Nome (ex.: Checkout Sheet v1)")}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                disabled={busy}
              />
              <Select
                value={newKind}
                onValueChange={(next) => {
                  if (next) setNewKind(next);
                }}
                disabled={busy}
              >
                <SelectTrigger aria-label={gt("Tipo do Artifact")} size="sm" className="w-44">
                  <SelectValue>{m(KIND_LABELS[newKind])}</SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  {ARTIFACT_KINDS.map((kind) => (
                    <SelectItem key={kind} value={kind}>
                      {m(KIND_LABELS[kind])}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
              <Button size="sm" type="submit" disabled={busy}>
                <T>Criar</T>
              </Button>
            </form>
          ) : null}
        </>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[240px_1fr]">
        <div className="min-h-0 border-r border-border bg-card/30">
          <ScrollArea className="h-full">
            <div className="flex flex-col gap-1 p-3">
              {artifacts.map((art) => {
                const selected = current?.id === art.id;
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => {
                      setActiveId(art.id);
                      setCodeEdit(null);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      selected
                        ? "bg-accent text-accent-foreground font-medium"
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{art.title}</div>
                      <div className="font-mono text-3xs opacity-70">
                        {`${art.kind} · v${art.version}`}
                      </div>
                    </div>
                    {art.published ? (
                      <Badge size="sm" variant="success">
                        <T>Live</T>
                      </Badge>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
          {current ? (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card/50 px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold">{current.title}</span>
                  <Badge size="sm" variant="secondary">
                    {`v${current.version}`}
                  </Badge>
                  {revisions.length > 1 ? (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-2xs text-muted-foreground">
                        <T>Versões:</T>
                      </span>
                      {revisions.slice(0, 8).map((rev) => (
                        <Button
                          key={rev.id}
                          size="xs"
                          variant={rev.version === current.version ? "default" : "outline"}
                          disabled={rev.version === current.version || busy}
                          onClick={() =>
                            void mutate("/api/studio/artifacts", {
                              op: "update",
                              id: current.id,
                              action: "use_version",
                              version: rev.version,
                            }).catch(() => undefined)
                          }
                        >
                          {`v${rev.version}`}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5">
                  {current.kind !== "code" ? (
                    <>
                      <Button
                        size="xs"
                        variant={current.published ? "outline" : "default"}
                        onClick={() =>
                          void mutate("/api/studio/artifacts", {
                            op: "update",
                            id: current.id,
                            action: current.published ? "unpublish" : "publish",
                          }).catch(() => undefined)
                        }
                      >
                        <GlobeIcon className="size-3" />
                        {current.published ? gt("Despublicar") : gt("Publicar local")}
                      </Button>
                      {previewHref ? (
                        <Button
                          size="xs"
                          variant="outline"
                          render={
                            <a href={previewHref} target="_blank" rel="noopener noreferrer" />
                          }
                        >
                          <T>Abrir isolado</T>
                          <ExternalLinkIcon className="size-3" />
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={gt("Excluir Artifact")}
                    onClick={() =>
                      void mutate("/api/studio/artifacts", {
                        op: "delete",
                        id: current.id,
                      }).catch(() => undefined)
                    }
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                </div>
              </div>

              {mode === "preview" && current.kind !== "code" ? (
                <div className="flex min-h-0 flex-1 justify-center overflow-auto scrollbar-gutter-both rounded-xl border border-border bg-muted/40 p-2">
                  <iframe
                    key={`${current.id}-${current.version}`}
                    title={current.title}
                    srcDoc={buildSandboxedDoc(current.kind, current.code)}
                    sandbox={current.kind === "svg" ? "" : "allow-scripts"}
                    referrerPolicy="no-referrer"
                    className={`h-full rounded-lg border border-border bg-card ${
                      device === "mobile" ? "w-96" : "w-full"
                    }`}
                  />
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col gap-2">
                  <textarea
                    aria-label={gt("Código do Artifact")}
                    className="min-h-0 flex-1 rounded-lg border border-input bg-card p-3 font-mono text-xs text-foreground outline-none focus:ring-2 focus:ring-ring focus:ring-inset"
                    value={codeDraft}
                    onChange={(e) => setCodeEdit({ key: currentKey, code: e.target.value })}
                  />
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={busy || codeDraft === current.code}
                      onClick={async () => {
                        setBusy(true);
                        const saved = await mutate("/api/studio/artifacts", {
                          op: "update",
                          id: current.id,
                          action: "update_code",
                          code: codeDraft,
                        }).catch(() => null);
                        setBusy(false);
                        if (saved) {
                          setCodeEdit(null);
                          setMode("preview");
                        }
                      }}
                    >
                      <T>
                        Salvar v<Var>{current.version + 1}</Var>
                      </T>
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-xs text-muted-foreground">
              <T>
                Crie seu primeiro Artifact clicando em <strong>Novo Artifact</strong>.
              </T>
            </div>
          )}
        </div>
      </div>
    </StudioPageShell>
  );
}
