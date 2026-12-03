import { msg } from "gt-react";
import { useEffect, useState } from "react";

import { resolvePrimaryEnvironmentHttpUrl } from "~/environments/primary";
import { readDesktopPrimaryBearerToken } from "~/environments/primary/desktopAuth";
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

const isSameOriginBrowserPrimary = (): boolean => {
  if (
    typeof window === "undefined" ||
    window.desktopBridge !== undefined ||
    !window.location.origin.startsWith("http")
  ) {
    return false;
  }
  return new URL(resolvePrimaryEnvironmentHttpUrl("/")).origin === window.location.origin;
};

const requestStudioJson = async <T>(
  pathname: string,
  options?: { readonly method?: "GET" | "POST"; readonly body?: Record<string, unknown> },
): Promise<T> => {
  const url = resolvePrimaryEnvironmentHttpUrl(pathname);
  const sameOrigin = isSameOriginBrowserPrimary();
  const headers = new Headers();

  if (options?.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (!sameOrigin) {
    const bearerToken = await readDesktopPrimaryBearerToken();
    if (bearerToken) {
      headers.set("Authorization", `Bearer ${bearerToken}`);
    }
  }

  const res = await fetch(url, {
    method: options?.method ?? "GET",
    credentials: sameOrigin ? "include" : "omit",
    headers,
    ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const rawText = await res.text();
  let parsed: (T & { error?: string }) | null = null;
  if (rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText) as T & { error?: string };
    } catch {
      throw new Error(
        m(msg("Resposta inesperada do servidor local do Studio (HTTP {status})."), {
          status: res.status,
        }),
      );
    }
  }

  if (!res.ok || parsed === null) {
    throw new Error(parsed?.error ?? `HTTP ${res.status}`);
  }
  return parsed;
};

export const fetchStudioSnapshot = (): Promise<StudioSnapshot> =>
  requestStudioJson<StudioSnapshot>("/api/studio/snapshot");

export const mutateStudio = (
  pathname:
    | "/api/studio/tasks"
    | "/api/studio/docs"
    | "/api/studio/artifacts"
    | "/api/studio/personas",
  body: Record<string, unknown>,
): Promise<{ snapshot?: StudioSnapshot }> =>
  requestStudioJson<{ snapshot?: StudioSnapshot }>(pathname, {
    method: "POST",
    body,
  });

export const resolveStudioPreviewUrl = (slug: string): string | null => {
  try {
    return resolvePrimaryEnvironmentHttpUrl(`/api/studio/preview/${encodeURIComponent(slug)}`);
  } catch {
    return null;
  }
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
    setError(null);
    const data = await fetchStudioSnapshot().catch((err: unknown) => {
      setError(err instanceof Error ? err.message : m(msg("Erro ao carregar Studio.")));
      return null;
    });
    if (data !== null) {
      setSnapshot(data);
    }
    setLoading(false);
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- loads initial local Studio snapshot from the primary environment backend on mount
  useEffect(() => {
    let cancelled = false;
    void fetchStudioSnapshot()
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
    pathname:
      | "/api/studio/tasks"
      | "/api/studio/docs"
      | "/api/studio/artifacts"
      | "/api/studio/personas",
    body: Record<string, unknown>,
  ) => {
    setError(null);
    const res = await mutateStudio(pathname, body).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : m(msg("Erro ao salvar no Studio.")));
      return null;
    });
    if (res === null) {
      return null;
    }
    if (res.snapshot) {
      setSnapshot(res.snapshot);
    } else {
      await refresh();
    }
    return res;
  };

  return { snapshot, loading, error, refresh, mutate };
};
