import type { Request, Response } from "express";

export interface LiveSyncPayload {
  type: "matches_updated" | "stats_updated" | "stats_page_updated" | "leagues_updated";
  changedDateKeys?: string[];
  changedMatchIds?: string[];
  affectedClubIds?: string[];
  affectedClubNames?: string[];
  updatedLeagues?: string[];
  leagueId?: string;
  statsChanged: boolean;
  updatedAt: string;
}

const sseClients = new Set<Response>();

export function registerSseClient(req: Request, res: Response): void {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  res.write(
    `event: connected\ndata: ${JSON.stringify({ ok: true, connectedAt: new Date().toISOString() })}\n\n`
  );

  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25_000);

  req.on("close", () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
}

export function broadcastLiveUpdate(payload: LiveSyncPayload): void {
  if (sseClients.size === 0) return;
  const serialized = `event: live_sync\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(serialized);
    } catch {
      sseClients.delete(client);
    }
  }
}
