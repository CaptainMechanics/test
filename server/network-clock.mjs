import { randomBytes } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { performance } from 'node:perf_hooks';

const NTP_EPOCH_SECONDS = 2_208_988_800;
const NTP_ERA_SECONDS = 2 ** 32;
const DEFAULT_SERVERS = ['ntp.aliyun.com', 'ntp1.aliyun.com', 'time.cloudflare.com'];
const MIN_TIME = Date.parse('2020-01-01T00:00:00Z');
const MAX_TIME = Date.parse('2100-01-01T00:00:00Z');

function readTimestamp(packet, offset) {
  let seconds = packet.readUInt32BE(offset) - NTP_EPOCH_SECONDS;
  if (seconds < 0) seconds += NTP_ERA_SECONDS;
  return (seconds + packet.readUInt32BE(offset + 4) / NTP_ERA_SECONDS) * 1000;
}

export function queryNtpTime(host, { port = 123, timeoutMs = 2500, signal } = {}) {
  return new Promise((resolve, reject) => {
    const socket = createSocket('udp4');
    const request = Buffer.alloc(48);
    request[0] = 0x23;
    randomBytes(8).copy(request, 40);
    let sentAt;
    let settled = false;
    const timer = setTimeout(() => finish(new Error(`${host}: time request timed out`)), timeoutMs);
    const abort = () => finish(new Error('Time request cancelled'));

    function finish(error, result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      try {
        socket.close();
      } catch {
        // A DNS or permission failure can occur before the socket has opened.
      }
      if (error) reject(error);
      else resolve(result);
    }

    socket.on('error', (error) => finish(error));
    socket.on('message', (packet) => {
      const receivedAtMs = performance.now();
      if (packet.length < 48 || sentAt === undefined) return;
      const mode = packet[0] & 7;
      const version = (packet[0] >> 3) & 7;
      if (
        mode !== 4 ||
        version < 3 ||
        version > 4 ||
        packet[0] >> 6 === 3 ||
        packet[1] < 1 ||
        packet[1] > 15 ||
        !packet.subarray(24, 32).equals(request.subarray(40, 48))
      ) {
        return;
      }
      const receivedTime = readTimestamp(packet, 32);
      const transmittedTime = readTimestamp(packet, 40);
      const roundTripMs = receivedAtMs - sentAt;
      const serverProcessingMs = transmittedTime - receivedTime;
      if (
        receivedTime < MIN_TIME ||
        transmittedTime > MAX_TIME ||
        serverProcessingMs < 0 ||
        serverProcessingMs > roundTripMs + 100
      ) {
        return;
      }
      const unixMs = transmittedTime + Math.max(0, roundTripMs - serverProcessingMs) / 2;
      finish(null, { unixMs, receivedAtMs, source: host });
    });
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, { once: true });
    socket.connect(port, host, () => {
      if (settled) return;
      sentAt = performance.now();
      socket.send(request, (error) => {
        if (error) finish(error);
      });
    });
  });
}

function beijingTimestamp(unixMs) {
  return new Date(unixMs + 8 * 60 * 60 * 1000).toISOString().slice(0, 16).replace('T', ' ');
}

export function createNetworkClock({
  servers = DEFAULT_SERVERS,
  port = 123,
  timeoutMs = 2500,
  queryTime = queryNtpTime,
  monotonicNow = () => performance.now(),
  resyncAfterMs = 10 * 60 * 1000,
  retryAfterMs = 30 * 1000,
  maxHoldoverMs = 24 * 60 * 60 * 1000,
} = {}) {
  let anchor = null;
  let lastAttemptMs = null;
  let lastAttemptFailed = false;
  let pending = null;

  function getStatus() {
    const ageMs = anchor ? Math.max(0, monotonicNow() - anchor.receivedAtMs) : Infinity;
    const synchronized = ageMs <= maxHoldoverMs;
    const currentTime = synchronized ? beijingTimestamp(anchor.unixMs + ageMs) : null;
    const status = !synchronized ? 'unavailable' : lastAttemptFailed ? 'holdover' : 'synced';
    return {
      synchronized,
      status,
      timeZone: 'Asia/Shanghai',
      currentTime,
      currentDate: currentTime?.slice(0, 10) ?? null,
      currentMonth: currentTime?.slice(0, 7) ?? null,
      source: anchor?.source ?? null,
      lastSyncedAt: anchor ? new Date(anchor.unixMs).toISOString() : null,
      message:
        status === 'unavailable'
          ? '网络时间尚未校准，请检查网络连接；暂时不能新增品牌或登记库存变动，历史数据仍可查看。'
          : status === 'holdover'
            ? '暂时无法重新联网校时，正在使用本次运行已校准的时间继续计时。'
            : '已联网校时，统一使用北京时间（UTC+8）。',
    };
  }

  function synchronize() {
    if (pending) return pending;
    const now = monotonicNow();
    const interval = lastAttemptFailed ? retryAfterMs : resyncAfterMs;
    if (lastAttemptMs !== null && now - lastAttemptMs < interval) {
      return Promise.resolve(getStatus());
    }
    lastAttemptMs = now;
    const controller = new AbortController();
    pending = (async () => {
      try {
        const sample = await Promise.any(
          servers.map((host) =>
            Promise.resolve().then(() =>
              queryTime(host, { port, timeoutMs, signal: controller.signal }),
            ),
          ),
        );
        anchor = sample;
        lastAttemptFailed = false;
      } catch {
        lastAttemptFailed = true;
      } finally {
        controller.abort();
        pending = null;
      }
      return getStatus();
    })();
    return pending;
  }

  return { getStatus, synchronize };
}
