import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { isTrustedHost, isTrustedOrigin, CSP } = require(
  '../electron/security.cjs',
) as {
  isTrustedHost: (host: string | undefined, port: number) => boolean;
  isTrustedOrigin: (origin: string | undefined, port: number) => boolean;
  CSP: string;
};

describe('Electron 本地服务安全', () => {
  it('只接受本机 Host', () => {
    assert.equal(isTrustedHost('127.0.0.1:47831', 47831), true);
    assert.equal(isTrustedHost('localhost:47831', 47831), true);
    assert.equal(isTrustedHost('evil.example:47831', 47831), false);
    assert.equal(isTrustedHost(undefined, 47831), false);
    assert.equal(isTrustedHost('127.0.0.1:9999', 47831), false);
  });

  it('Origin 要么没有，要么是本机来源', () => {
    assert.equal(isTrustedOrigin(undefined, 47831), true);
    assert.equal(isTrustedOrigin('http://127.0.0.1:47831', 47831), true);
    assert.equal(isTrustedOrigin('http://localhost:47831', 47831), true);
    assert.equal(isTrustedOrigin('https://evil.example', 47831), false);
  });

  it('CSP 禁止内联脚本和对象嵌入', () => {
    assert.match(CSP, /script-src 'self'/);
    assert.match(CSP, /object-src 'none'/);
    assert.match(CSP, /frame-ancestors 'none'/);
  });
});
