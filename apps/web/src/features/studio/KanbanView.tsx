import { useNavigate } from "@tanstack/react-router";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  KanbanSquareIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { ScrollArea } from "~/components/ui/scroll-area";
import { SidebarInset } from "~/components/ui/sidebar";

import { PersonasBar } from "./PersonasBar";
import {
  buildThreadPromptUrl,
  useStudioSnapshot,
  type StudioTask,
  type StudioTaskPriority,
  type StudioTaskStatus,
} from "./studioApi";

const COLUMNS: readonly StudioTaskStatus[] = ["Backlog", "Doing", "Review", "Done"];

const PRIORITY_BADGE = {
  urgent: { label: msg("Urgente"), variant: "error" as const },
  high: { label: msg("Alta"), variant: "warning" as const },
  medium: { label: msg("Média"), variant: "info" as const },
  low: { label: msg("Baixa"), variant: "secondary" as const },
};

export function KanbanView() {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const { snapshot, loading, error, mutate } = useStudioSnapshot();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<StudioTaskPriority>("high");
  const [assignee, setAssignee] = useState("@hilo");
  const [labelsRaw, setLabelsRaw] = useState("");
  const [selectedPersonaId, setSelectedPersonaId] = useState<string | null>("per_hilo");
  const [busy, setBusy] = useState(false);

  const selectedPersona = snapshot?.personas.find((p) => p.id === selectedPersonaId) ?? null;

  const list = snapshot?.tasks ?? [];
  const trimmedQuery = query.trim().toLowerCase();
  const filteredTasks = trimmedQuery
    ? list.filter(
        (t) =>
          t.code.toLowerCase().includes(trimmedQuery) ||
          t.title.toLowerCase().includes(trimmedQuery) ||
          t.assignee.toLowerCase().includes(trimmedQuery) ||
          t.labels.some((l) => l.toLowerCase().includes(trimmedQuery)),
      )
    : list;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      return;
    }
    setBusy(true);
    try {
      await mutate("/api/studio/tasks", "POST", {
        title: title.trim(),
        description: description.trim(),
        priority,
        assignee: assignee.trim() || "Danilo",
        labels: labelsRaw
          .split(",")
          .map((l) => l.trim())
          .filter(Boolean),
      });
      setTitle("");
      setDescription("");
      setLabelsRaw("");
      setCreating(false);
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (task: StudioTask, delta: -1 | 1) => {
    const idx = COLUMNS.indexOf(task.status);
    const nextStatus = COLUMNS[idx + delta];
    if (!nextStatus) {
      return;
    }
    await mutate("/api/studio/tasks", "PATCH", {
      id: task.id,
      status: nextStatus,
    });
  };

  const handleRunAsThread = async (task: StudioTask) => {
    if (task.status === "Backlog") {
      await mutate("/api/studio/tasks", "PATCH", {
        id: task.id,
        status: "Doing",
      });
    }
    const prompt = [
      `Trabalhe na task ${task.code}: ${task.title}`,
      task.description ? `\nContexto:\n${task.description}` : "",
      task.labels.length > 0 ? `\nLabels: ${task.labels.join(", ")}` : "",
    ].join("");
    const href = buildThreadPromptUrl({ prompt, persona: selectedPersona });
    void navigate({ href });
  };

  return (
    <SidebarInset className="flex h-dvh min-h-0 flex-col overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div className="flex items-center gap-2.5">
          <KanbanSquareIcon className="size-4 text-muted-foreground" />
          <h1 className="text-sm font-semibold text-foreground">
            <T>Kanban Studio</T>
          </h1>
          <Badge variant="secondary">
            <T>
              <Var>{filteredTasks.length}</Var> de <Var>{snapshot?.tasks.length ?? 0}</Var>
            </T>
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Input
            aria-label={gt("Buscar tasks")}
            className="w-56"
            placeholder={gt("Buscar código, título ou label...")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button size="sm" onClick={() => setCreating((v) => !v)}>
            <PlusIcon className="size-3.5" />
            <T>Nova task</T>
          </Button>
        </div>
      </header>

      <div className="flex shrink-0 flex-col gap-2.5 border-b border-border px-5 py-3">
        {snapshot && (
          <PersonasBar
            personas={snapshot.personas}
            selectedId={selectedPersonaId}
            onSelect={setSelectedPersonaId}
            onCreate={async (input) => {
              await mutate("/api/studio/personas", "POST", input);
            }}
            onDelete={async (id) => {
              await mutate(`/api/studio/personas?id=${encodeURIComponent(id)}`, "DELETE");
            }}
          />
        )}

        {creating && (
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-4"
          >
            <Input
              aria-label={gt("Título da task")}
              className="sm:col-span-2"
              placeholder={gt("Título da task...")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={busy}
            />
            <select
              aria-label={gt("Prioridade da task")}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
              value={priority}
              onChange={(e) => setPriority(e.target.value as StudioTaskPriority)}
              disabled={busy}
            >
              <option value="urgent">{gt("Urgente")}</option>
              <option value="high">{gt("Alta")}</option>
              <option value="medium">{gt("Média")}</option>
              <option value="low">{gt("Baixa")}</option>
            </select>
            <Input
              aria-label={gt("Responsável")}
              placeholder={gt("@hilo ou Danilo")}
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              disabled={busy}
            />
            <Input
              aria-label={gt("Descrição da task")}
              className="sm:col-span-2"
              placeholder={gt("Descrição / critérios de aceite...")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={busy}
            />
            <Input
              aria-label={gt("Labels separadas por vírgula")}
              placeholder={gt("Labels (ex.: ui, mcp)")}
              value={labelsRaw}
              onChange={(e) => setLabelsRaw(e.target.value)}
              disabled={busy}
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" type="button" variant="ghost" onClick={() => setCreating(false)}>
                <T>Cancelar</T>
              </Button>
              <Button size="sm" type="submit" disabled={busy}>
                <T>Criar task</T>
              </Button>
            </div>
          </form>
        )}

        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-foreground">
            {error}
          </div>
        )}
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="grid min-h-full grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col, colIdx) => {
            const colTasks = filteredTasks.filter((t) => t.status === col);
            return (
              <section
                key={col}
                className="flex min-h-60 flex-col gap-2.5 rounded-xl border border-border bg-card/40 p-3"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-foreground">{col}</span>
                  <Badge size="sm" variant="secondary">
                    {colTasks.length}
                  </Badge>
                </div>

                {loading && (
                  <p className="px-1 text-xs text-muted-foreground">
                    <T>Carregando...</T>
                  </p>
                )}

                {!loading && colTasks.length === 0 && (
                  <p className="px-1 py-4 text-center text-xs text-muted-foreground">
                    <T>
                      Nenhuma task em <Var>{col}</Var>
                    </T>
                  </p>
                )}

                <div className="flex flex-col gap-2">
                  {colTasks.map((task) => {
                    const prio = PRIORITY_BADGE[task.priority];
                    return (
                      <article
                        key={task.id}
                        className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3 shadow-xs transition-colors hover:border-ring/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-2xs text-muted-foreground">
                            {task.code}
                          </span>
                          <Badge size="sm" variant={prio.variant}>
                            {m(prio.label)}
                          </Badge>
                        </div>

                        <h2 className="text-xs leading-snug font-medium text-foreground">
                          {task.title}
                        </h2>

                        {task.description && (
                          <p className="line-clamp-3 text-2xs leading-relaxed text-muted-foreground">
                            {task.description}
                          </p>
                        )}

                        {task.labels.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {task.labels.map((label) => (
                              <Badge key={label} size="sm" variant="outline">
                                {label}
                              </Badge>
                            ))}
                          </div>
                        )}

                        <div className="mt-1 flex items-center justify-between gap-1 border-t border-border/60 pt-2">
                          <span className="font-mono text-2xs text-muted-foreground">
                            {task.assignee}
                          </span>
                          <div className="flex items-center gap-1">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              disabled={colIdx === 0}
                              aria-label={gt("Mover para coluna anterior")}
                              onClick={() => void handleMove(task, -1)}
                            >
                              <ArrowLeftIcon className="size-3" />
                            </Button>
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              disabled={colIdx === COLUMNS.length - 1}
                              aria-label={gt("Mover para próxima coluna")}
                              onClick={() => void handleMove(task, 1)}
                            >
                              <ArrowRightIcon className="size-3" />
                            </Button>
                            <Button
                              size="xs"
                              variant="secondary"
                              title={gt("Abrir nova Thread no T3 Code com o contexto desta task")}
                              onClick={() => void handleRunAsThread(task)}
                            >
                              <PlayIcon className="size-3" />
                              <T>Executar</T>
                            </Button>
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label={gt("Excluir {code}", { code: task.code })}
                              onClick={() =>
                                void mutate(
                                  `/api/studio/tasks?id=${encodeURIComponent(task.id)}`,
                                  "DELETE",
                                )
                              }
                            >
                              <Trash2Icon className="size-3" />
                            </Button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </ScrollArea>
    </SidebarInset>
  );
}
