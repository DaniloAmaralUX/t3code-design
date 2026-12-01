import { createFileRoute } from "@tanstack/react-router";

import { DocsView } from "../features/studio/DocsView";

export const Route = createFileRoute("/_chat/docs")({
  component: DocsView,
});
