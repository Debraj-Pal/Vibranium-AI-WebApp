import path from "path";
import express from "express";
import { app } from "./api/index.ts";

const PORT = Number(process.env.PORT) || 3000;

if (!process.env.VERCEL) {
  if (process.env.NODE_ENV === "production") {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const vitePkg = "vite";
    import(/* @vite-ignore */ vitePkg).then(({ createServer }) => {
      createServer({
        server: { middlewareMode: true },
        appType: "spa",
      }).then((vite) => {
        app.use(vite.middlewares);
      });
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Vibranium AI backend running on http://localhost:${PORT}`);
  });
}

export default app;
