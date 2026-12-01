import { msg } from "gt-react";
import { useEffect, useState } from "react";

import { m } from "~/i18n/messages";

export type StudioTaskStatus = "Backlog" | "Doing" | "Review" | "Done";
export type StudioTaskPriority = "urgent" | "high" | "medium" | "low";
export type StudioArtifactKind = "html" | "svg" | "code";

export interface StudioTask {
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
  readonly status: "pending" | "approved" | "rejected";
  readonly createdAt: string;
  readonly decidedAt: string | null;
}

export interface StudioDoc {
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

export interface StudioArtifact {
  readonly id: string;
  readonly title: string;
  readonly kind: StudioArtifactKind;
  readonly code: string;
  readonly version: number;
  readonly slug: string;
  readonly published: boolean;
  readonly updatedAt: string;
}

export interface StudioPersona {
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

const requestJson = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `HTTP ${res.status}`);
  }
  return data;
};

export const buildThreadPromptUrl = ({
  prompt,
  persona,
}: {
  prompt: string;
  persona?: StudioPersona | null;
}): string => {
  const fullPrompt = persona
    ? `[Persona @${persona.handle}: ${persona.name} (${persona.role})]\nInstrucoes: ${persona.instructions}\n\n${prompt}`
    : prompt;
  return `/new?prompt=${encodeURIComponent(fullPrompt.slice(0, 7500))}`;
};

export const useStudioSnapshot = () => {
  const [snapshot, setSnapshot] = useState<StudioSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setError(null);
      const data = await requestJson<StudioSnapshot>("/api/studio/snapshot");
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : m(msg("Erro ao carregar Studio.")));
    } finally {
      setLoading(false);
    }
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- loads initial local Studio snapshot from /api/studio/snapshot on mount
  useEffect(() => {
    let cancelled = false;
    void requestJson<StudioSnapshot>("/api/studio/snapshot")
      .then((data) => {
        if (!cancelled) {
          setSnapshot(data);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : m(msg("Erro ao carregar Studio.")));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const mutate = async (
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: Record<string, unknown>,
  ) => {
    const res = await requestJson<{ snapshot?: StudioSnapshot }>(url, {
      method,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (res.snapshot) {
      setSnapshot(res.snapshot);
    } else {
      await refresh();
    }
    return res;
  };

  return { snapshot, loading, error, refresh, mutate };
};
