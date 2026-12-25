declare const WebSocketPair: { new (): [WebSocket, WebSocket] };

/** Per-user Durable Object WebSocket hub for sub-2s cross-device sync pings. */
export class EmberSyncHub {
  private readonly ctx: { acceptWebSocket(ws: WebSocket): void; getWebSockets(): WebSocket[] };

  constructor(ctx: { acceptWebSocket(ws: WebSocket): void; getWebSockets(): WebSocket[] }) {
    this.ctx = ctx;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("upgrade")?.toLowerCase() === "websocket") {
      const pair = new WebSocketPair();
      const [client, server] = [pair[0], pair[1]];
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client } as ResponseInit);
    }

    if (request.method === "POST") {
      const payload = await request.text();
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.send(payload);
        } catch {
          try {
            ws.close(1011, "send failed");
          } catch {
            /* ignore closed socket */
          }
        }
      }
      return new Response("ok");
    }

    return new Response("Method not allowed", { status: 405 });
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (message === "ping") {
      try {
        ws.send("pong");
      } catch {
        /* ignore */
      }
    }
  }
}
