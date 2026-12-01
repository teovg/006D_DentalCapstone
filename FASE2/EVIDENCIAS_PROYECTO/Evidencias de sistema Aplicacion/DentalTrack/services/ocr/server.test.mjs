import { createServer } from 'node:http';
import { once } from 'node:events';
import { Buffer } from 'node:buffer';
import { describe, it, expect, vi } from 'vitest';
import { createOcrHandler, resolveOcrEngine } from './server.mjs';

const TINY_PNG = Buffer.from([
  137, 80, 78, 71, 13, 10, 26, 10,
  0, 0, 0, 13, 73, 72, 68, 82,
  0, 0, 0, 1, 0, 0, 0, 1,
]);

describe('OCR engine resolution', () => {
  it('prioritizes explicit rapidocr, paddle or tesseract overrides', () => {
    expect(resolveOcrEngine({ env: { DENTALTRACK_OCR_ENGINE: 'rapidocr' } })).toMatchObject({
      engine: 'rapidocr',
      label: 'rapidocr-onnx',
    });
    expect(resolveOcrEngine({ env: { DENTALTRACK_OCR_ENGINE: 'paddle' } })).toMatchObject({
      engine: 'paddle',
      label: 'paddleocr-v5-latin',
    });
    expect(resolveOcrEngine({ env: { DENTALTRACK_OCR_ENGINE: 'tesseract' } })).toMatchObject({
      engine: 'tesseract',
      label: 'tesseract-spa',
    });
  });

  it('auto-detects rapidocr before paddle and falls back to tesseract when no venv exists', () => {
    expect(
      resolveOcrEngine({
        env: {},
        exists: (p) => p.includes('rapidocr-venv'),
      }).engine,
    ).toBe('rapidocr');

    expect(
      resolveOcrEngine({
        env: {},
        exists: (p) => p.includes('paddle-venv'),
      }).engine,
    ).toBe('paddle');

    expect(
      resolveOcrEngine({
        env: {},
        exists: () => false,
      }).engine,
    ).toBe('tesseract');
  });
});

describe('OCR HTTP service', () => {
  it('exposes /health with active engine and recognizes valid PNG bytes', async () => {
    const recognize = vi.fn(async () => ({
      text: 'Endodoncia molar 16 $180.000',
      lines: [{ text: 'Endodoncia molar 16 $180.000', x: 0.5, y: 0.2, left: 0.1, right: 0.9, top: 0.15, bottom: 0.25, score: 0.97 }],
      engine: 'rapidocr-onnx',
    }));
    const server = createServer(
      createOcrHandler({
        engineInfo: { engine: 'rapidocr', label: 'rapidocr-onnx', python: 'python3' },
        recognize,
      }),
    );
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const health = await fetch(`${base}/health`);
      expect(health.status).toBe(200);
      expect(await health.json()).toEqual({ engine: 'rapidocr-onnx', fallback: 'tesseract-spa' });

      const res = await fetch(`${base}/recognize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'image/png',
          'Content-Length': String(TINY_PNG.length),
          Origin: 'http://127.0.0.1:8115',
        },
        body: TINY_PNG,
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.engine).toBe('rapidocr-onnx');
      expect(body.text).toContain('Endodoncia');
      expect(recognize).toHaveBeenCalledTimes(1);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('rejects third-party origins, unsupported MIME types and fake PNG payloads', async () => {
    const recognize = vi.fn();
    const server = createServer(
      createOcrHandler({
        engineInfo: { engine: 'tesseract', label: 'tesseract-spa', python: null },
        recognize,
      }),
    );
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const badOrigin = await fetch(`${base}/recognize`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/png', Origin: 'https://evil.example' },
        body: TINY_PNG,
      });
      expect(badOrigin.status).toBe(403);

      const badMime = await fetch(`${base}/recognize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/pdf', Origin: 'http://127.0.0.1:8115' },
        body: Buffer.from('%PDF-1.4'),
      });
      expect(badMime.status).toBe(415);

      const fakePng = await fetch(`${base}/recognize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'image/png',
          'Content-Length': '12',
          Origin: 'http://127.0.0.1:8115',
        },
        body: Buffer.from('not-a-png!!!'),
      });
      expect(fakePng.status).toBe(415);
      expect(recognize).not.toHaveBeenCalled();
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
