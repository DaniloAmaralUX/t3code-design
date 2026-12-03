import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { FileTextIcon, KanbanSquareIcon, LayersIcon, RefreshCwIcon } from "lucide-react";
import type { ReactNode } from "react";

import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";

type StudioSection = "kanban" | "docs" | "canvas";

export function StudioPageShell({
  activeSection,
  icon,
  title,
  breadcrumbLabel,
  badge,
  toolbar,
  error,
  onRetry,
  children,
}: {
  readonly activeSection: StudioSection;
  readonly icon: ReactNode;
  readonly title: ReactNode;
  readonly breadcrumbLabel: string;
  readonly badge?: ReactNode;
  readonly toolbar?: ReactNode;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const navigate = useNavigate();

  return (
    <SidebarInset className="flex h-dvh min-h-0 flex-col overflow-hidden overscroll-y-none">
      <WorkspacePageHeader
        electron={isElectron}
        className="relative border-b border-border/60 bg-background"
      >
        <WorkspaceBreadcrumb ariaLabel={breadcrumbLabel} className="min-w-0">
          <WorkspaceBreadcrumbItem current className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              {icon}
              <h1 className="truncate">{title}</h1>
              {badge !== undefined ? <Badge variant="secondary">{badge}</Badge> : null}
            </div>
          </WorkspaceBreadcrumbItem>
        </WorkspaceBreadcrumb>

        <div className="min-w-0 flex-1" />

        <nav
          aria-label={gt("Navegação do Studio")}
          className="flex shrink-0 items-center gap-1 [-webkit-app-region:no-drag]"
          data-workspace-titlebar-controls
        >
          <Button
            size="xs"
            variant={activeSection === "kanban" ? "secondary" : "ghost"}
            onClick={() => void navigate({ to: "/kanban" })}
          >
            <KanbanSquareIcon className="size-3.5" />
            <T>Kanban</T>
          </Button>
          <Button
            size="xs"
            variant={activeSection === "docs" ? "secondary" : "ghost"}
            onClick={() => void navigate({ to: "/docs" })}
          >
            <FileTextIcon className="size-3.5" />
            <T>Docs</T>
          </Button>
          <Button
            size="xs"
            variant={activeSection === "canvas" ? "secondary" : "ghost"}
            onClick={() => void navigate({ to: "/canvas" })}
          >
            <LayersIcon className="size-3.5" />
            <T>Canvas</T>
          </Button>
        </nav>
      </WorkspacePageHeader>

      {toolbar !== undefined ? (
        <div className="flex shrink-0 flex-col gap-2.5 border-b border-border/60 bg-background px-5 py-3">
          {toolbar}
        </div>
      ) : null}

      {error !== null ? (
        <div className="mx-5 mt-3 flex shrink-0 items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-foreground">
          <span className="min-w-0 truncate">{error}</span>
          <Button size="xs" variant="outline" onClick={onRetry}>
            <RefreshCwIcon className="size-3" />
            <T>Tentar novamente</T>
          </Button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
    </SidebarInset>
  );
}
