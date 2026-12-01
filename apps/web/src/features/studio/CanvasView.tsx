import { T, useGT, Var } from "gt-react";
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
import { SidebarInset } from "~/components/ui/sidebar";

import { useStudioSnapshot, type StudioArtifact, type StudioArtifactKind } from "./studioApi";

const SANDBOX_CSP_META =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none';\">";

const buildSandboxedDoc = (kind: StudioArtifactKind, code: string): string => {
  if (kind === "svg") {
    return `<!doctype html><html><head><meta charset="utf-8">${SANDBOX_CSP_META}</head><body style="margin:0;min-height:100vh;background:#0c0c09;display:grid;place-items:center">${code}</body></html>`;
  }
  if (/<head[^>]*>/i.test(code)) {
    return code.replace(/<head[^>]*>/i, (m) => `${m}\n${SANDBOX_CSP_META}`);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${SANDBOX_CSP_META}</head><body>${code}</body></html>`;
};

export function CanvasView() {
  const gt = useGT();
  const { snapshot, error, mutate } = useStudioSnapshot();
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      return;
    }
    setBusy(true);
    try {
      const starter =
        newKind === "svg"
          ? `<svg width="240" height="140" viewBox="0 0 240 140" xmlns="http://www.w3.org/2000/svg"><rect width="240" height="140" rx="16" fill="#1d1d16"/><text x="120" y="76" text-anchor="middle" fill="#fbfbf9" font-family="sans-serif" font-size="16">${newTitle.trim()}</text></svg>`
          : `<!doctype html><html><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0c09;color:#fbfbf9;font-family:system-ui"><h1>${newTitle.trim()}</h1></body></html>`;
      await mutate("/api/studio/artifacts", "POST", {
        title: newTitle.trim(),
        kind: newKind,
        code: starter,
      });
      setNewTitle("");
      setCreating(false);
      setMode("preview");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SidebarInset className="flex h-dvh min-h-0 flex-col overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
        <div className="flex items-center gap-2.5">
          <LayersIcon className="size-4 text-muted-foreground" />
          <h1 className="text-sm font-semibold text-foreground">
            <T>Canvas &amp; Mini-Apps</T>
          </h1>
          <Badge variant="secondary">{artifacts.length}</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {current && (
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

              {mode === "preview" && (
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
                    <T>390px</T>
                  </Button>
                </div>
              )}
            </>
          )}

          <Button size="sm" onClick={() => setCreating((v) => !v)}>
            <PlusIcon className="size-3.5" />
            <T>Novo Artifact</T>
          </Button>
        </div>
      </header>

      {creating && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="flex flex-wrap items-center gap-2 border-b border-border bg-card/60 px-5 py-3"
        >
          <Input
            aria-label={gt("Título do Artifact")}
            className="w-64"
            placeholder={gt("Nome (ex.: Checkout Sheet v1)")}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            disabled={busy}
          />
          <select
            aria-label={gt("Tipo do Artifact")}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as StudioArtifactKind)}
            disabled={busy}
          >
            <option value="html">{gt("HTML Interativo")}</option>
            <option value="svg">{gt("SVG Vetorial")}</option>
            <option value="code">{gt("Snippet de Código")}</option>
          </select>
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
                    {art.published && (
                      <Badge size="sm" variant="success">
                        <T>Live</T>
                      </Badge>
                    )}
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
                  {revisions.length > 1 && (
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
                            void mutate("/api/studio/artifacts", "PATCH", {
                              id: current.id,
                              action: "use_version",
                              version: rev.version,
                            })
                          }
                        >
                          {`v${rev.version}`}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {current.kind !== "code" && (
                    <>
                      <Button
                        size="xs"
                        variant={current.published ? "outline" : "default"}
                        onClick={() =>
                          void mutate("/api/studio/artifacts", "PATCH", {
                            id: current.id,
                            action: current.published ? "unpublish" : "publish",
                          })
                        }
                      >
                        <GlobeIcon className="size-3" />
                        {current.published ? gt("Despublicar") : gt("Publicar local")}
                      </Button>
                      {current.published && (
                        <a
                          href={`/api/studio/preview/${current.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-6 items-center gap-1 rounded-md border border-border px-2 font-mono text-2xs text-foreground hover:bg-accent"
                        >
                          <T>Abrir isolado</T>
                          <ExternalLinkIcon className="size-3" />
                        </a>
                      )}
                    </>
                  )}
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={gt("Excluir Artifact")}
                    onClick={() =>
                      void mutate(
                        `/api/studio/artifacts?id=${encodeURIComponent(current.id)}`,
                        "DELETE",
                      )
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
                        try {
                          await mutate("/api/studio/artifacts", "PATCH", {
                            id: current.id,
                            action: "update_code",
                            code: codeDraft,
                          });
                          setCodeEdit(null);
                          setMode("preview");
                        } finally {
                          setBusy(false);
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
    </SidebarInset>
  );
}
