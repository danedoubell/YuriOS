/** @vitest-environment jsdom */
/* A murmur is said to herself (SPEC §15.5): the room says so, instead of
 * wearing the greeting's "she spoke first" for a line nobody was meant to
 * answer. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';

const SOURCE = readFileSync(resolve(process.cwd(), 'js/chat.js'), 'utf8');

class FakeEventSource {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.close = vi.fn();
    FakeEventSource.instances.push(this);
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeEventSource.instances = [];
  delete window.WorldChat;
  delete window.YuriOSRuntime;
  document.body.innerHTML = '';
});

async function room() {
  document.body.innerHTML = '<div id="messages"></div>';
  window.YuriOSRuntime = { apiPath: (path) => path, httpPath: (path) => path };
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (String(url).startsWith('/api/history')) {
      return { ok: true, json: async () => ({ messages: [] }) };
    }
    if (url === '/api/inbox') return { ok: true, json: async () => ({ entries: [] }) };
    throw new Error(`unexpected request: ${url}`);
  }));
  vi.stubGlobal('EventSource', FakeEventSource);

  // eslint-disable-next-line no-new-func
  new Function(SOURCE)();
  await window.WorldChat.connect();
  const es = FakeEventSource.instances[0];
  es.onopen();
  await new Promise((resolve) => setTimeout(resolve, 20));
  return es;
}

const line = (es, body) => es.onmessage({ data: JSON.stringify(body) });
const last = () => document.querySelector('#messages .msg.her:last-child');

it('says a murmur is a murmur, and a greeting is not', async () => {
  const es = await room();
  line(es, { type: 'message', id: 'm1', role: 'assistant', text: 'The rain again.',
             ts: '2026-12-03T16:00:00', proactive: true, origin: 'murmur' });
  const tag = last().querySelector('.who em');
  expect(tag.textContent).toBe('· murmuring to herself');
  expect(tag.className).toBe('murmur');

  line(es, { type: 'message', id: 'm2', role: 'assistant', text: 'There you are.',
             ts: '2026-12-03T16:01:00', proactive: true });
  expect(last().querySelector('.who em').textContent).toBe('· she spoke first');
});
