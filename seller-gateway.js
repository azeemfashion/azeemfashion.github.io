// Dedicated Seller Dashboard Gateway on 0.0.0.0:3001
// Opens Seller Dashboard directly at "/" while proxying /api/* and assets to 127.0.0.1:3000
// Gives the owner a dedicated 1-click Live Link straight into the Seller Panel!

import http from "node:http";

const GATEWAY_PORT = Number(process.env.SELLER_PORT || 3001);
const UPSTREAM_PORT = Number(process.env.UPSTREAM_PORT || 3000);

const server = http.createServer((req, res) => {
  let targetPath = req.url || "/";
  if (targetPath === "/" || targetPath.startsWith("/?")) {
    targetPath = targetPath.replace("/", "/seller.html");
  } else if (
    targetPath === "/store" ||
    targetPath === "/store/" ||
    targetPath === "/index.html"
  ) {
    targetPath = "/index.html";
  }

  const proxyReq = http.request(
    {
      hostname: "127.0.0.1",
      port: UPSTREAM_PORT,
      path: targetPath,
      method: req.method,
      headers: {
        ...req.headers,
        host: `127.0.0.1:${UPSTREAM_PORT}`,
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on("error", (err) => {
    res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Seller Dashboard upstream starting... please refresh in a moment. " + err.message);
  });

  req.pipe(proxyReq);
});

server.listen(GATEWAY_PORT, "0.0.0.0", () => {
  console.log(`Azeem Fashion Seller Dashboard Panel live on http://0.0.0.0:${GATEWAY_PORT}`);
});
