/**
 * Lightweight Prometheus-compatible metrics collector (no PII or secrets logged).
 */
const metricsState = {
  httpRequestsTotal: 0,
  httpErrorsTotal: 0,
  httpDurationMsSum: 0,
  statusBuckets: new Map()
};

function metricsMiddleware(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    metricsState.httpRequestsTotal += 1;
    metricsState.httpDurationMsSum += durationMs;
    if (res.statusCode >= 500) {
      metricsState.httpErrorsTotal += 1;
    }
    const bucketKey = `${Math.floor(res.statusCode / 100)}xx`;
    metricsState.statusBuckets.set(bucketKey, (metricsState.statusBuckets.get(bucketKey) || 0) + 1);
  });
  next();
}

function renderPrometheusMetrics() {
  const mem = process.memoryUsage();
  const lines = [
    '# HELP supermarket_http_requests_total Total HTTP requests handled',
    '# TYPE supermarket_http_requests_total counter',
    `supermarket_http_requests_total ${metricsState.httpRequestsTotal}`,
    '# HELP supermarket_http_errors_total Total HTTP 5xx errors',
    '# TYPE supermarket_http_errors_total counter',
    `supermarket_http_errors_total ${metricsState.httpErrorsTotal}`,
    '# HELP supermarket_http_request_duration_ms_sum Cumulative HTTP request duration in ms',
    '# TYPE supermarket_http_request_duration_ms_sum counter',
    `supermarket_http_request_duration_ms_sum ${metricsState.httpDurationMsSum.toFixed(2)}`,
    '# HELP supermarket_process_uptime_seconds Node.js process uptime in seconds',
    '# TYPE supermarket_process_uptime_seconds gauge',
    `supermarket_process_uptime_seconds ${Math.floor(process.uptime())}`,
    '# HELP supermarket_process_resident_memory_bytes Resident set size memory in bytes',
    '# TYPE supermarket_process_resident_memory_bytes gauge',
    `supermarket_process_resident_memory_bytes ${mem.rss}`
  ];

  for (const [bucket, count] of metricsState.statusBuckets.entries()) {
    lines.push(`supermarket_http_responses_bucket{class="${bucket}"} ${count}`);
  }

  return `${lines.join('\n')}\n`;
}

module.exports = {
  metricsMiddleware,
  renderPrometheusMetrics
};
