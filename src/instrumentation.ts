/** Error tracking and tracing switch on when their settings are present. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.SENTRY_DSN) (await import("@sentry/node")).init({ dsn: process.env.SENTRY_DSN, environment: process.env.APP_ENV ?? process.env.NODE_ENV });
  if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) { const [{ NodeSDK }, { OTLPTraceExporter }, { getNodeAutoInstrumentations }] = await Promise.all([import("@opentelemetry/sdk-node"), import("@opentelemetry/exporter-trace-otlp-http"), import("@opentelemetry/auto-instrumentations-node")]); new NodeSDK({ serviceName: "gym-app", traceExporter: new OTLPTraceExporter(), instrumentations: [getNodeAutoInstrumentations({ "@opentelemetry/instrumentation-fs": { enabled: false } })] }).start(); }
}
export async function onRequestError(err: unknown, req: { path: string; method: string }, ctx: { routePath: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return; const e = err as Error & { digest?: string };
  console.error(JSON.stringify({ level: "error", at: new Date().toISOString(), msg: e.message, digest: e.digest, method: req.method, route: ctx.routePath, stack: e.stack?.split("\n").slice(0, 6) }));
  if (process.env.SENTRY_DSN) (await import("@sentry/node")).captureException(err);
}
