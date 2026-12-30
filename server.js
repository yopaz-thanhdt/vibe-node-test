const http = require("node:http");

const port = Number(process.env.PORT || 8080);
http.createServer((request, response) => {
  response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  response.end((process.env.GREETING || "Hello from Node.js") + "\n");
}).listen(port, "0.0.0.0");
