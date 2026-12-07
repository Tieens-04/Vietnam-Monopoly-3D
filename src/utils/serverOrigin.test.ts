import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveApiUrl,
  resolveConfiguredServerOrigin,
  resolveInviteUrl,
  resolveWsUrl,
} from './serverOrigin';

test('resolveConfiguredServerOrigin normalizes trailing slashes and rejects invalid schemes', () => {
  assert.equal(resolveConfiguredServerOrigin('https://game.example.com///'), 'https://game.example.com');
  assert.equal(resolveConfiguredServerOrigin('http://192.168.1.50:3000/'), 'http://192.168.1.50:3000');
  assert.equal(resolveConfiguredServerOrigin('ftp://invalid.example.com'), null);
  assert.equal(resolveConfiguredServerOrigin('not-a-url'), null);
  assert.equal(resolveConfiguredServerOrigin('   '), null);
});

test('resolveApiUrl keeps relative path by default and prepends override when configured', () => {
  assert.equal(resolveApiUrl('/api/bot-quip'), '/api/bot-quip');
  assert.equal(resolveApiUrl('api/rtc-config'), '/api/rtc-config');
  assert.equal(
    resolveApiUrl('/api/bot-quip', 'https://api.cophu.vn/'),
    'https://api.cophu.vn/api/bot-quip'
  );
});

test('resolveWsUrl uses current location on web and switches protocol for configured origin', () => {
  assert.equal(
    resolveWsUrl('/ws', null, { protocol: 'https:', host: 'play.example.com' }),
    'wss://play.example.com/ws'
  );
  assert.equal(
    resolveWsUrl('/ws', null, { protocol: 'http:', host: 'localhost:3000' }),
    'ws://localhost:3000/ws'
  );
  assert.equal(
    resolveWsUrl('/ws', 'https://srv.example.com:8443', { protocol: 'http:', host: 'localhost' }),
    'wss://srv.example.com:8443/ws'
  );
});

test('resolveInviteUrl builds shareable room links for web and packaged app overrides', () => {
  assert.equal(
    resolveInviteUrl('ab12', null, 'https://cophu.vn'),
    'https://cophu.vn/?room=AB12'
  );
  assert.equal(
    resolveInviteUrl('ab12', 'https://srv.cophu.vn/', 'capacitor://localhost'),
    'https://srv.cophu.vn/?room=AB12'
  );
  assert.equal(resolveInviteUrl('   ', 'https://srv.cophu.vn/'), '');
});
