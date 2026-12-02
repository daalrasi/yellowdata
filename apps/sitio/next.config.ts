import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // En Docker (Droplet) se compila en modo standalone: imagen pequeña con `node server.js`.
  // En cPanel se sigue usando `next start`, por eso solo se activa con NEXT_STANDALONE=1.
  ...(process.env.NEXT_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  turbopack: {
    root: path.join(__dirname),
  },
};

export default nextConfig;
