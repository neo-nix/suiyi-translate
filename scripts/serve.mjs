import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname } from "node:path";
const root = resolve(".");
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      const pathname =
        url.pathname === "/"
          ? "/test-pages/reading.html"
          : decodeURIComponent(url.pathname);
      const path = resolve(root, "." + pathname);
      if (!path.startsWith(root + "/")) {
        res.writeHead(403).end();
        return;
      }
      const data = await readFile(path);
      res.setHeader(
        "Content-Type",
        {
          ".html": "text/html; charset=utf-8",
          ".js": "text/javascript",
          ".css": "text/css",
          ".png": "image/png",
        }[extname(path)] ?? "text/plain; charset=utf-8",
      );
      res.end(data);
    } catch {
      res.writeHead(404).end("Not found");
    }
  })
  .listen(4173, "127.0.0.1", () =>
    console.log("Reading fixture: http://127.0.0.1:4173"),
  );
