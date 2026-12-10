/**
 * 网络请求：直连不通时自动改走代理。
 * 代理来源顺序：VS Code 的 http.proxy 设置 > 环境变量 > 无。
 * 只依赖 Node 内置模块，不引三方库。
 */

import * as https from 'https';
import * as net from 'net';
import * as tls from 'tls';

export interface ProxySource {
  /** VS Code 的 http.proxy 设置 */
  setting?: string;
  /** 进程环境变量 */
  env?: NodeJS.ProcessEnv;
}

/** 找出可用的代理地址，没有则返回 undefined */
export function resolveProxy(source: ProxySource): string | undefined {
  const setting = (source.setting || '').trim();
  if (setting && setting !== 'null') {
    return normalizeProxy(setting);
  }
  const env = source.env || {};
  for (const key of ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy']) {
    const value = (env[key] || '').trim();
    if (value) {
      return normalizeProxy(value);
    }
  }
  return undefined;
}

export function normalizeProxy(value: string): string {
  const raw = value.trim();
  if (!raw) {
    return raw;
  }
  const withScheme = raw.includes('://') ? raw : `http://${raw}`;
  return withScheme.replace(/\/+$/, '');
}

/** 通过 HTTP 代理发 CONNECT 隧道再走 TLS */
function connectThroughProxy(target: URL, proxy: string, timeout: number): Promise<tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const p = new URL(proxy);
    const port = Number(p.port || 80);
    const socket = net.connect(port, p.hostname);
    let buffer = Buffer.alloc(0);
    let done = false;
    const fail = (err: Error): void => {
      if (!done) {
        done = true;
        socket.destroy();
        reject(err);
      }
    };
    socket.setTimeout(timeout, () => fail(new Error('代理连接超时')));
    socket.on('error', fail);
    socket.on('connect', () => {
      const hostport = `${target.hostname}:${target.port || 443}`;
      socket.write(`CONNECT ${hostport} HTTP/1.1\r\nHost: ${hostport}\r\n\r\n`);
    });
    const onData = (chunk: Buffer): void => {
      buffer = Buffer.concat([buffer, chunk]);
      const idx = buffer.indexOf('\r\n\r\n');
      if (idx < 0) {
        return;
      }
      const head = buffer.slice(0, idx).toString('latin1');
      if (!/^HTTP\/1\.[01] 200/.test(head)) {
        fail(new Error(`代理拒绝连接：${head.split('\r\n')[0]}`));
        return;
      }
      const rest = buffer.slice(idx + 4);
      socket.removeListener('data', onData);
      socket.unshift(rest);
      const secure = tls.connect({ socket, servername: target.hostname }, () => {
        if (!done) {
          done = true;
          resolve(secure);
        }
      });
      secure.on('error', fail);
    };
    socket.on('data', onData);
  });
}

function directRequest(url: string, timeout: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { 'User-Agent': 'volcano-wsv' }, timeout },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks);
          if ((res.statusCode ?? 0) >= 400) {
            reject(new Error(`HTTP ${res.statusCode}`));
            return;
          }
          resolve(body);
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('请求超时')));
    req.on('error', reject);
  });
}

function proxiedRequest(url: string, proxy: string, timeout: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    connectThroughProxy(target, proxy, timeout).then(
      (secure) => {
        const req = https.request(
          {
            host: target.hostname,
            path: target.pathname + target.search,
            method: 'GET',
            agent: false,
            createConnection: () => secure,
            headers: { 'User-Agent': 'volcano-wsv', Host: target.hostname },
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (c: Buffer) => chunks.push(c));
            res.on('end', () => {
              const body = Buffer.concat(chunks);
              if ((res.statusCode ?? 0) >= 400) {
                reject(new Error(`HTTP ${res.statusCode}`));
                return;
              }
              resolve(body);
            });
          },
        );
        req.on('error', reject);
        req.end();
      },
      reject,
    );
  });
}

/** 取回内容：先直连，失败再走代理 */
export async function fetchBytes(url: string, proxy: string | undefined, timeout = 20000): Promise<Buffer> {
  try {
    return await directRequest(url, timeout);
  } catch (err) {
    if (!proxy) {
      throw err;
    }
    return proxiedRequest(url, proxy, timeout);
  }
}

export async function fetchText(url: string, proxy: string | undefined, timeout = 20000): Promise<string> {
  return (await fetchBytes(url, proxy, timeout)).toString('utf8');
}