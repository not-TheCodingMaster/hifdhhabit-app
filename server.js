// Serves the app, for trying it on your own computer or hosting it on Render.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".png": "image/png",
};

// Only the files added here can be reached from the web
const files = {};
const add = (route, file) => { files[route] = { type: TYPES[path.extname(file)], body: fs.readFileSync(path.join(__dirname, file)) }; };
for (const name of fs.readdirSync(__dirname)) if (TYPES[path.extname(name)]) add(`/${name}`, name);
files["/"] = files["/index.html"];

const port = process.env.PORT || 3000;

const send = (req, res, status, type, body) => {
  res.writeHead(status, {
    "Content-Type": type,
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(req.method === "HEAD" ? undefined : body);
};

const server = http.createServer((req, res) => {
  const route = req.url.split("?")[0];
  if (req.method !== "GET" && req.method !== "HEAD") return send(req, res, 405, "text/plain; charset=utf-8", "Method not allowed");
  if (Object.hasOwn(files, route)) return send(req, res, 200, files[route].type, files[route].body);
  if (route === "/healthz") return send(req, res, 200, "text/plain; charset=utf-8", "ok");
  send(req, res, 404, "text/plain; charset=utf-8", "Not found");
});

server.listen(port, "0.0.0.0", () => console.log(`HifdhHabit is running on port ${port}`));

// Render sends SIGTERM when it replaces the server with a new version
process.on("SIGTERM", () => server.close(() => process.exit(0)));
