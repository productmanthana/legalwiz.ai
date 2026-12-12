import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

// Security headers on every API response (no sniffing, no framing, HSTS, strict referrer).
app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));
app.disable("x-powered-by");
// The web app calls the API from its own origin, so other websites get no CORS access to it.
app.use(cors({ origin: false }));
// Statement imports send xlsx/pdf content as base64 in JSON, so allow larger bodies.
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
