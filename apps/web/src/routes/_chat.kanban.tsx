import { createFileRoute } from "@tanstack/react-router";

import { KanbanView } from "../features/studio/KanbanView";

export const Route = createFileRoute("/_chat/kanban")({
  component: KanbanView,
});
