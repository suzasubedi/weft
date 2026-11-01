import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Serves /api/product during `npm run dev` using the same code as the Vercel function,
 * so product links work locally without the Vercel CLI.
 */
function productApiInDev(): Plugin {
  return {
    name: "fabric-check-product-api",
    configureServer(server) {
      server.middlewares.use("/api/product", async (req, res) => {
        const { handleProductRequest } = await server.ssrLoadModule("/server/readProduct.ts");
        const url = new URL(req.url ?? "", "http://localhost").searchParams.get("url");
        const { status, body } = await handleProductRequest(url);
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(body));
      });
    },
  };
}

// `base` lets the same build work on Vercel/Netlify (root) and GitHub Pages (/repo-name/).
// For GitHub Pages, build with:  BASE_PATH=/fabric-check/ npm run build
export default defineConfig({
  plugins: [react(), productApiInDev()],
  base: process.env.BASE_PATH ?? "/",
});
