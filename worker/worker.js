export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // CORS headers for browser access
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Sync-Key",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    // Only allow /sync
    if (url.pathname !== "/sync") {
      return new Response("Not found", { status: 404, headers: cors });
    }

    // Authenticate
    const key = request.headers.get("X-Sync-Key");
    if (!key || key !== env.SYNC_PASSPHRASE) {
      return new Response("Unauthorized", { status: 401, headers: cors });
    }

    // GET — retrieve synced data
    if (request.method === "GET") {
      const raw = await env.NEWTAB_SYNC.get("data");
      if (!raw) {
        return new Response(JSON.stringify({ exists: false }), {
          status: 200,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      return new Response(raw, {
        status: 200,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // PUT — save synced data
    if (request.method === "PUT") {
      let body;
      try {
        body = await request.json();
      } catch {
        return new Response("Invalid JSON", { status: 400, headers: cors });
      }

      // Attach server timestamp
      body.serverUpdatedAt = Date.now();

      await env.NEWTAB_SYNC.put("data", JSON.stringify(body));

      return new Response(JSON.stringify({ ok: true, serverUpdatedAt: body.serverUpdatedAt }), {
        status: 200,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    return new Response("Method not allowed", { status: 405, headers: cors });
  },
};
