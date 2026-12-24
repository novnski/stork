/** Remote client tracing and OTLP export are disabled. */
export function configureClientTracing(): Promise<void> {
  return Promise.resolve();
}
