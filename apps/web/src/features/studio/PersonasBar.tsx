import { T, useGT } from "gt-react";
import { BotIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";

import type { StudioPersona } from "./studioApi";

export function PersonasBar({
  personas,
  selectedId,
  onSelect,
  onCreate,
  onDelete,
}: {
  personas: readonly StudioPersona[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onCreate: (input: {
    name: string;
    handle: string;
    role: string;
    instructions: string;
  }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const gt = useGT();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [role, setRole] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(name.trim() && handle.trim() && instructions.trim())) {
      return;
    }
    setBusy(true);
    const ok = await onCreate({
      name: name.trim(),
      handle: handle.trim(),
      role: role.trim() || gt("Especialista"),
      instructions: instructions.trim(),
    })
      .then(() => true)
      .catch(() => false);
    setBusy(false);
    if (ok) {
      setName("");
      setHandle("");
      setRole("");
      setInstructions("");
      setAdding(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-card/60 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <BotIcon className="size-3.5" />
          <T>Persona para Threads:</T>
        </span>
        <Button
          size="xs"
          variant={selectedId === null ? "default" : "outline"}
          onClick={() => onSelect(null)}
        >
          <T>Padrão T3</T>
        </Button>
        {personas.map((persona) => {
          const active = selectedId === persona.id;
          return (
            <div key={persona.id} className="inline-flex items-center gap-1">
              <Button
                size="xs"
                variant={active ? "default" : "outline"}
                title={gt("{role}: {instructions}", {
                  role: persona.role,
                  instructions: persona.instructions,
                })}
                onClick={() => onSelect(active ? null : persona.id)}
              >
                <span className="size-2 rounded-full" style={{ backgroundColor: persona.accent }} />
                {`@${persona.handle}`}
                <Badge size="sm" variant="secondary">
                  {persona.name}
                </Badge>
              </Button>
              {persona.id !== "per_hilo" && persona.id !== "per_mira" && (
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={gt("Remover persona {name}", { name: persona.name })}
                  onClick={() => void onDelete(persona.id)}
                >
                  <Trash2Icon className="size-3" />
                </Button>
              )}
            </div>
          );
        })}
        <Button size="xs" variant="ghost" onClick={() => setAdding((v) => !v)}>
          <PlusIcon className="size-3.5" />
          <T>Nova persona</T>
        </Button>
      </div>

      {adding && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="grid grid-cols-1 gap-2 border-t border-border pt-2 sm:grid-cols-3"
        >
          <Input
            aria-label={gt("Nome da persona")}
            placeholder={gt("Nome (ex.: Luna)")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={busy}
          />
          <Input
            aria-label={gt("Handle da persona")}
            placeholder={gt("Handle (ex.: luna)")}
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            disabled={busy}
          />
          <Input
            aria-label={gt("Papel da persona")}
            placeholder={gt("Papel (ex.: QA & Security)")}
            value={role}
            onChange={(e) => setRole(e.target.value)}
            disabled={busy}
          />
          <div className="flex gap-2 sm:col-span-3">
            <Input
              aria-label={gt("Instruções da persona")}
              placeholder={gt("Instruções injetadas ao abrir uma thread...")}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              disabled={busy}
            />
            <Button size="sm" type="submit" disabled={busy}>
              <T>Salvar</T>
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
