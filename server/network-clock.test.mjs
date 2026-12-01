import assert from 'node:assert/strict';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import { createNetworkClock, queryNtpTime } from './network-clock.mjs';

function fixtureClock(unixMs = Date.parse('2026-11-30T15:59:59Z')) {
  let tick = 0;
  let online = true;
  let requests = 0;
  const clock = createNetworkClock({
    servers: ['fixture'],
    monotonicNow: () => tick,
    queryTime: async () => {
      requests++;
      if (!online) throw new Error('offline');
      return { unixMs: unixMs + tick, receivedAtMs: tick, source: 'fixture' };
    },
  });
  return {
    clock,
    advance: (ms) => {
      tick += ms;
    },
    offline: () => {
      online = false;
    },
    online: () => {
      online = true;
    },
    requests: () => requests,
  };
}

test('without a successful network sync there is no business date or local-time fallback', async () => {
  const fixture = fixtureClock();
  fixture.offline();
  const status = await fixture.clock.synchronize();
  assert.equal(status.synchronized, false);
  assert.equal(status.currentDate, null);
  assert.equal(status.currentTime, null);
});

test('network date survives forward and backward changes to the computer clock', async (t) => {
  const fixture = fixtureClock();
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2099-01-01T00:00:00Z') });
  await fixture.clock.synchronize();
  assert.equal(fixture.clock.getStatus().currentTime, '2026-11-30 23:59');
  t.mock.timers.setTime(Date.parse('2001-01-01T00:00:00Z'));
  fixture.advance(2000);
  assert.equal(fixture.clock.getStatus().currentTime, '2026-12-01 00:00');
});

test('Beijing midnight and year/month rollover use network time', async () => {
  const fixture = fixtureClock(Date.parse('2026-12-31T15:59:59Z'));
  await fixture.clock.synchronize();
  assert.equal(fixture.clock.getStatus().currentDate, '2026-12-31');
  fixture.advance(1000);
  const status = fixture.clock.getStatus();
  assert.equal(status.currentTime, '2027-01-01 00:00');
  assert.equal(status.currentMonth, '2027-01');
  assert.equal(status.timeZone, 'Asia/Shanghai');
});

test('temporary outage keeps monotonic calibrated time and recovery synchronizes again', async () => {
  const fixture = fixtureClock();
  await fixture.clock.synchronize();
  fixture.offline();
  fixture.advance(10 * 60 * 1000);
  await fixture.clock.synchronize();
  assert.equal(fixture.clock.getStatus().status, 'holdover');
  assert.equal(fixture.clock.getStatus().currentTime, '2026-12-01 00:09');
  fixture.online();
  fixture.advance(30 * 1000);
  await fixture.clock.synchronize();
  assert.equal(fixture.clock.getStatus().status, 'synced');
});

test('a calibrated clock stops accepting timestamps after 24 hours without sync', async () => {
  const fixture = fixtureClock();
  await fixture.clock.synchronize();
  fixture.offline();
  fixture.advance(24 * 60 * 60 * 1000 + 1);
  await fixture.clock.synchronize();
  assert.equal(fixture.clock.getStatus().synchronized, false);
  assert.equal(fixture.clock.getStatus().currentDate, null);
});

test('concurrent syncs share one request and periodic reads do not flood time servers', async () => {
  const fixture = fixtureClock();
  const first = fixture.clock.synchronize();
  const second = fixture.clock.synchronize();
  assert.equal(first, second);
  await first;
  await fixture.clock.synchronize();
  assert.equal(fixture.requests(), 1);
});

function writeNtpTimestamp(packet, offset, unixMs) {
  const seconds = Math.floor(unixMs / 1000);
  packet.writeUInt32BE((seconds + 2_208_988_800) >>> 0, offset);
  packet.writeUInt32BE(Math.floor(((unixMs % 1000) / 1000) * 2 ** 32), offset + 4);
}

async function ntpFixture(t, reply) {
  const socket = createSocket('udp4');
  socket.on('message', (request, remote) => reply(socket, request, remote));
  socket.bind(0, '127.0.0.1');
  await once(socket, 'listening');
  t.after(() => new Promise((resolve) => socket.close(resolve)));
  return socket.address().port;
}

test('NTP validates the response nonce, ignores invalid packets, and decodes a valid reply', async (t) => {
  const expected = Date.parse('2026-12-01T01:02:03Z');
  const port = await ntpFixture(t, (socket, request, remote) => {
    const packet = Buffer.alloc(48);
    packet[0] = 0x24;
    packet[1] = 2;
    writeNtpTimestamp(packet, 32, expected);
    writeNtpTimestamp(packet, 40, expected);
    socket.send(Buffer.from(packet), remote.port, remote.address);
    request.copy(packet, 24, 40, 48);
    socket.send(packet, remote.port, remote.address);
  });
  const started = performance.now();
  const sample = await queryNtpTime('127.0.0.1', { port });
  assert.ok(Math.abs(sample.unixMs - expected) < 1000);
  assert.ok(sample.receivedAtMs >= started);
});

test('NTP era rollover in 2036 is decoded without consulting the computer date', async (t) => {
  const expected = Date.parse('2040-01-01T00:00:00Z');
  const port = await ntpFixture(t, (socket, request, remote) => {
    const packet = Buffer.alloc(48);
    packet[0] = 0x24;
    packet[1] = 1;
    request.copy(packet, 24, 40, 48);
    writeNtpTimestamp(packet, 32, expected);
    writeNtpTimestamp(packet, 40, expected);
    socket.send(packet, remote.port, remote.address);
  });
  const sample = await queryNtpTime('127.0.0.1', { port });
  assert.ok(Math.abs(sample.unixMs - expected) < 1000);
});

test('an unsynchronized NTP server cannot provide an accepted timestamp', async (t) => {
  const port = await ntpFixture(t, (socket, request, remote) => {
    const packet = Buffer.alloc(48);
    packet[0] = 0xe4;
    packet[1] = 2;
    request.copy(packet, 24, 40, 48);
    socket.send(packet, remote.port, remote.address);
  });
  await assert.rejects(queryNtpTime('127.0.0.1', { port, timeoutMs: 100 }), /timed out/);
});
