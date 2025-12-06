/**
 * Spike Test
 *
 * Purpose: Test system behavior under sudden traffic spikes
 *
 * Scenario:
 * - Normal load: 10 users
 * - Sudden spike: 10 -> 100 users instantly
 * - Brief spike duration: 1 minute
 * - Return to normal: 100 -> 10 users
 *
 * This simulates scenarios like:
 * - Product Hunt launch
 * - Hacker News front page
 * - Marketing campaign traffic burst
 *
 * Run:
 *   k6 run tests/load/spike.js
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import {
  BASE_URL,
  getHeaders,
  TEST_DATA,
  validateEnv,
  ENDPOINTS,
} from './config.js';

// Custom metrics
const errorRate = new Rate('errors');
const recoveryErrors = new Rate('recovery_errors');
const spikeLatency = new Trend('spike_latency_ms');
const normalLatency = new Trend('normal_latency_ms');
const apiCalls = new Counter('api_calls');

// Spike test configuration
export const options = {
  stages: [
    { duration: '30s', target: 10 },  // Warm up to normal load
    { duration: '1m', target: 10 },   // Normal load period
    { duration: '10s', target: 100 }, // SPIKE! Rapid increase
    { duration: '1m', target: 100 },  // Maintain spike
    { duration: '10s', target: 10 },  // Rapid decrease
    { duration: '1m', target: 10 },   // Recovery period
    { duration: '30s', target: 0 },   // Ramp down
  ],
  thresholds: {
    // During spike, we accept some degradation
    http_req_duration: ['p(95)<3000'],  // p95 < 3s during spike
    http_req_failed: ['rate<0.1'],      // Up to 10% errors during spike

    // Normal periods should be healthy
    normal_latency_ms: ['p(95)<500'],
    recovery_errors: ['rate<0.02'],     // Recovery should have < 2% errors
  },
};

// Track which phase we're in
let currentPhase = 'warmup';

export function setup() {
  if (!validateEnv()) {
    throw new Error('Environment validation failed');
  }

  console.log('='.repeat(60));
  console.log('SPIKE TEST - Testing sudden traffic bursts');
  console.log('='.repeat(60));
  console.log(`Target: ${BASE_URL}`);
  console.log('Phases:');
  console.log('  1. Warmup: 10 users (30s)');
  console.log('  2. Normal: 10 users (1m)');
  console.log('  3. SPIKE: 10 -> 100 users (10s)');
  console.log('  4. Peak: 100 users (1m)');
  console.log('  5. Drop: 100 -> 10 users (10s)');
  console.log('  6. Recovery: 10 users (1m)');
  console.log('='.repeat(60));

  return { startTime: Date.now() };
}

// Determine current phase based on time
function getPhase(elapsedMs) {
  const elapsed = elapsedMs / 1000; // to seconds
  if (elapsed < 30) return 'warmup';
  if (elapsed < 90) return 'normal';
  if (elapsed < 100) return 'spike_up';
  if (elapsed < 160) return 'peak';
  if (elapsed < 170) return 'spike_down';
  if (elapsed < 230) return 'recovery';
  return 'cooldown';
}

export default function (data) {
  const headers = getHeaders();
  const elapsed = Date.now() - data.startTime;
  const phase = getPhase(elapsed);

  // Different behavior based on phase
  const isSpikePeriod = phase === 'spike_up' || phase === 'peak' || phase === 'spike_down';
  const isRecovery = phase === 'recovery';

  group('Dashboard Load', () => {
    const start = Date.now();

    const responses = http.batch([
      ['GET', `${BASE_URL}${ENDPOINTS.projects(TEST_DATA.orgId)}`, null, { headers, timeout: '30s' }],
      ['GET', `${BASE_URL}${ENDPOINTS.billingUsage}`, null, { headers, timeout: '30s' }],
      ['GET', `${BASE_URL}${ENDPOINTS.vaultKey}`, null, { headers, timeout: '30s' }],
    ]);

    const latency = Date.now() - start;
    apiCalls.add(3);

    // Track latency separately for spike vs normal periods
    if (isSpikePeriod) {
      spikeLatency.add(latency);
    } else {
      normalLatency.add(latency);
    }

    // Track errors
    responses.forEach((res) => {
      const hasError = res.status !== 200 && res.status !== 0;
      errorRate.add(hasError);

      // Specifically track recovery errors
      if (isRecovery) {
        recoveryErrors.add(hasError);
      }
    });

    check(responses[0], {
      'projects: responded': (r) => r.status !== 0,
      'projects: success or graceful fail': (r) =>
        r.status === 200 || r.status === 429 || r.status === 503,
    });
  });

  sleep(0.3);

  group('Secrets Load', () => {
    const start = Date.now();
    const res = http.get(
      `${BASE_URL}${ENDPOINTS.secrets(TEST_DATA.projectId, TEST_DATA.envId)}`,
      { headers, timeout: '30s' }
    );

    const latency = Date.now() - start;
    apiCalls.add(1);

    if (isSpikePeriod) {
      spikeLatency.add(latency);
    } else {
      normalLatency.add(latency);
    }

    const hasError = res.status !== 200 && res.status !== 0;
    errorRate.add(hasError);
    if (isRecovery) {
      recoveryErrors.add(hasError);
    }

    check(res, {
      'secrets: responded': (r) => r.status !== 0,
    });
  });

  sleep(0.3);

  group('Vault Key', () => {
    const res = http.get(`${BASE_URL}${ENDPOINTS.vaultKey}`, { headers, timeout: '10s' });
    apiCalls.add(1);

    const hasError = res.status !== 200 && res.status !== 0;
    errorRate.add(hasError);
    if (isRecovery) {
      recoveryErrors.add(hasError);
    }
  });

  // Variable think time based on phase
  if (isSpikePeriod) {
    sleep(Math.random() * 0.5 + 0.3); // Faster during spike
  } else {
    sleep(Math.random() * 1.5 + 0.5); // Normal think time
  }
}

export function teardown(data) {
  const duration = (Date.now() - data.startTime) / 1000;
  console.log('\n' + '='.repeat(60));
  console.log('SPIKE TEST COMPLETE');
  console.log('='.repeat(60));
  console.log(`Total duration: ${(duration / 60).toFixed(1)} minutes`);
  console.log('');
  console.log('Key metrics to check:');
  console.log('  - spike_latency_ms: Latency during spike (< 3s acceptable)');
  console.log('  - normal_latency_ms: Latency during normal load (< 500ms)');
  console.log('  - recovery_errors: Error rate after spike (< 2% means good recovery)');
  console.log('');
  console.log('Signs of good spike handling:');
  console.log('  1. Errors during spike are acceptable (rate limiting working)');
  console.log('  2. Recovery period has low errors (system stabilized)');
  console.log('  3. Normal latency is restored after spike');
  console.log('='.repeat(60));
}
