import { createFileRoute } from "@tanstack/react-router";

import { CanvasView } from "../features/studio/CanvasView";

export const Route = createFileRoute("/_chat/canvas")({
  component: CanvasView,
});
