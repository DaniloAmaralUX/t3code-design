import { PRIMARY_LOCAL_ENVIRONMENT_ID, type DesktopBridge } from "@t3tools/contracts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { __resetDesktopPrimaryAuthForTests } from "~/environments/primary/desktopAuth";
import * as StudioApi from "./studioApi";

const EMPTY_SNAPSHOT = {
  taskCounter: 0,
  tasks: [],
  docs: [],
  docRevisions: [],
  docProposals: [],
  artifacts: [],
  artifactRevisions: [],
  personas: [],
};

describe("Studio client transport (Electron desktop & browser)", () => {
  afterEach(() => {
    __resetDesktopPrimaryAuthForTests();
    Reflect.deleteProperty(globalThis, "window");
    vi.unstubAllGlobals();
  });

  it("resolves primary backend URL with Bearer auth and credentials:omit in Electron desktop", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      // Reproduces the exact Electron failure: relative URLs hit t3code://app and return index.html.
      if (!url.startsWith("http://127.0.0.1:3773/")) {
        return new Response("<!doctype html><html><body>SPA</body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      }
      const headers = new Headers(init?.headers);
      if (init?.credentials !== "omit") {
        throw new TypeError("CORS error: wildcard origin cannot be used with credentials: include");
      }
      if (headers.get("authorization") !== "Bearer desktop-secret-token") {
        return Response.json({ error: "Sessão não autenticada." }, { status: 401 });
      }
      if (init?.method && init.method !== "GET" && init.method !== "POST") {
        throw new TypeError(
          `CORS error: method ${init.method} not in browserApiCorsAllowedMethods`,
        );
      }
      return Response.json(
        url.endsWith("/snapshot") ? EMPTY_SNAPSHOT : { snapshot: EMPTY_SNAPSHOT },
      );
    });

    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        location: { origin: "t3code://app", href: "t3code://app/kanban" },
        desktopBridge: {
          getLocalEnvironmentEnabled: () => true,
          getLocalEnvironmentBootstraps: () => [
            {
              id: PRIMARY_LOCAL_ENVIRONMENT_ID,
              label: "Local environment",
              httpBaseUrl: "http://127.0.0.1:3773",
              wsBaseUrl: "ws://127.0.0.1:3773",
              bootstrapToken: "bootstrap-token",
            },
          ],
          getLocalEnvironmentBearerToken: async () => "desktop-secret-token",
        } as unknown as DesktopBridge,
      },
    });

    const snapshot = await StudioApi.fetchStudioSnapshot();
    expect(snapshot).toEqual(EMPTY_SNAPSHOT);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:3773/api/studio/snapshot");

    await StudioApi.mutateStudio("/api/studio/tasks", {
      op: "delete",
      id: "tsk_1",
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe("http://127.0.0.1:3773/api/studio/tasks");
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("POST");

    expect(StudioApi.resolveStudioPreviewUrl("welcome-card")).toBe(
      "http://127.0.0.1:3773/api/studio/preview/welcome-card",
    );
  });

  it("uses cookie credentials on same-origin browser sessions without Authorization header", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      Response.json(EMPTY_SNAPSHOT),
    );
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        location: {
          origin: "http://127.0.0.1:5733",
          href: "http://127.0.0.1:5733/kanban",
        },
      },
    });

    const snapshot = await StudioApi.fetchStudioSnapshot();
    expect(snapshot).toEqual(EMPTY_SNAPSHOT);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:5733/api/studio/snapshot");
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe("include");
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get("authorization")).toBeNull();
  });

  it("reports a clear error instead of raw JSON parse failure when the server returns HTML", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("<!doctype html><html><body>Unexpected HTML</body></html>", {
            status: 200,
            headers: { "Content-Type": "text/html" },
          }),
      ),
    );
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        location: {
          origin: "http://127.0.0.1:5733",
          href: "http://127.0.0.1:5733/kanban",
        },
      },
    });

    await expect(StudioApi.fetchStudioSnapshot()).rejects.toThrow(/HTTP 200/);
  });
});
