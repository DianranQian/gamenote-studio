/*
 * 本地静态服务的请求校验。
 *
 * 服务只监听 127.0.0.1，但浏览器仍可能被 DNS rebinding 骗去访问它，
 * 所以必须检查 Host（以及浏览器带来的 Origin），只接受本机地址。
 */

function allowedHosts(port) {
  return new Set([
    `127.0.0.1:${port}`,
    `localhost:${port}`,
    `[::1]:${port}`,
  ]);
}

function allowedOrigins(port) {
  return new Set([
    `http://127.0.0.1:${port}`,
    `http://localhost:${port}`,
    `http://[::1]:${port}`,
  ]);
}

/** Host 必须是本机地址；缺失 Host（HTTP/1.0）也拒绝。 */
function isTrustedHost(host, port) {
  return typeof host === 'string' && allowedHosts(port).has(host);
}

/** 没有 Origin 的请求（普通导航）可以；带了就必须是本机来源。 */
function isTrustedOrigin(origin, port) {
  if (!origin) return true;
  return typeof origin === 'string' && allowedOrigins(port).has(origin);
}

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' http: https: ws: wss:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

module.exports = { isTrustedHost, isTrustedOrigin, CSP };
