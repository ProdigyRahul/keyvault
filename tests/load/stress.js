/**
 * Stress Test
 *
 * Purpose: Find the breaking point of the system under extreme load
 *
 * Scenario:
 * - Gradually increase to 100 concurrent users
 * - 5-minute steady state at peak
 * - Monitor for failures and degradation
 *
 * Run:
 *   k6 run tests/load/stress.js
 */

import http from 'k6/http';
import { check, sleep, group, fail } from 'k6';
import { Rate, Trend, Counter, Gauge } from 'k6/metrics';
import {
  BASE_URL,
  getHeaders,
  TEST_DATA,
  validateEnv,
  STRESS_THRESHOLDS,
  ENDPOINTS,
} from './config.js';

// Custom metrics
const errorRate = new Rate('errors');
const timeoutRate = new Rate('timeouts');
const secretsLatency = new Trend('secrets_latency_ms');
const dashboardLatency = new Trend('dashboard_latency_ms');
const apiCalls = new Counter('api_calls');
const activeVUs = new Gauge('active_vus');

// Stress test configuration
export const options = {
  stages: [
    { duration: '1m', target: 20 },   // Warm up to 20 users
    { duration: '2m', target: 50 },   // Ramp to 50 users
    { duration: '2m', target: 100 },  // Ramp to 100 users (stress level)
    { duration: '5m', target: 100 },  // Stay at 100 users (stress phase)
    { duration: '2m', target: 50 },   // Scale down to 50
    { duration: '1m', target: 0 },    // Ramp down to 0
  ],
  thresholds: {
    ...STRESS_THRESHOLDS,
    timeouts: ['rate<0.1'],           // Timeouts should be < 10%
    secrets_latency_ms: ['p(95)<2000'],
    dashboard_latency_ms: ['p(95)<3000'],
  },
};

// Setup function
export function setup() {
  if (!validateEnv()) {
    throw new Error('Environment validation failed');
  }

  console.log('='.repeat(60));
  console.log('STRESS TEST - Finding breaking point');
  console.log('='.repeat(60));
  console.log(`Target: ${BASE_URL}`);
  console.log(`Max VUs: 100`);
  console.log(`Duration: ~13 minutes`);
  console.log('='.repeat(60));

  return { startTime: Date.now() };
}

// Main test function
export default function () {
  const headers = getHeaders();
  activeVUs.add(__VU);

  // Higher intensity - less think time, more requests
  group('Dashboard Stress', () => {
    const start = Date.now();

    const responses = http.batch([
      ['GET', `${BASE_URL}${ENDPOINTS.projects(TEST_DATA.orgId)}`, null, { headers, timeout: '30s' }],
      ['GET', `${BASE_URL}${ENDPOINTS.billingUsage}`, null, { headers, timeout: '30s' }],
      ['GET', `${BASE_URL}${ENDPOINTS.vaultKey}`, null, { headers, timeout: '30s' }],
      ['GET', `${BASE_URL}${ENDPOINTS.auditLog(TEST_DATA.orgId)}`, null, { headers, timeout: '30s' }],
    ]);

    dashboardLatency.add(Date.now() - start);
    apiCalls.add(4);

    responses.forEach((res, i) => {
      const isTimeout = res.timings.duration >= 30000;
      timeoutRate.add(isTimeout);

      if (res.status !== 200 && res.status !== 0) {
        errorRate.add(true);
      } else {
        errorRate.add(false);
      }
    });

    check(responses[0], {
      'projects: status 200 or 503': (r) => r.status === 200 || r.status === 503,
    });
  });

  sleep(0.2); // Minimal pause

  // Secrets endpoint under stress
  group('Secrets Stress', () => {
    const start = Date.now();
    const res = http.get(
      `${BASE_URL}${ENDPOINTS.secrets(TEST_DATA.projectId, TEST_DATA.envId)}`,
      { headers, timeout: '30s' }
    );

    secretsLatency.add(Date.now() - start);
    apiCalls.add(1);

    const isTimeout = res.timings.duration >= 30000;
    timeoutRate.add(isTimeout);
    errorRate.add(res.status !== 200 && res.status !== 0);

    check(res, {
      'secrets: responded': (r) => r.status !== 0,
      'secrets: not server error': (r) => r.status < 500 || r.status === 503,
    });
  });

  sleep(0.2);

  // Team endpoints under stress
  group('Team Stress', () => {
    const responses = http.batch([
      ['GET', `${BASE_URL}${ENDPOINTS.members(TEST_DATA.orgId)}`, null, { headers, timeout: '30s' }],
      ['GET', `${BASE_URL}${ENDPOINTS.invites(TEST_DATA.orgId)}`, null, { headers, timeout: '30s' }],
    ]);

    apiCalls.add(2);

    responses.forEach((res) => {
      const isTimeout = res.timings.duration >= 30000;
      timeoutRate.add(isTimeout);
      errorRate.add(res.status !== 200 && res.status !== 0);
    });
  });

  sleep(0.2);

  // Rapid vault key fetches (simulates heavy page navigation)
  group('Vault Key Burst', () => {
    for (let i = 0; i < 3; i++) {
      const res = http.get(`${BASE_URL}${ENDPOINTS.vaultKey}`, { headers, timeout: '10s' });
      apiCalls.add(1);
      errorRate.add(res.status !== 200 && res.status !== 0);
      sleep(0.1);
    }
  });

  // Minimal think time during stress
  sleep(Math.random() * 0.5 + 0.5); // 0.5-1 seconds
}

// Teardown function
export function teardown(data) {
  const duration = (Date.now() - data.startTime) / 1000;
  console.log('\n' + '='.repeat(60));
  console.log('STRESS TEST COMPLETE');
  console.log('='.repeat(60));
  console.log(`Total duration: ${(duration / 60).toFixed(1)} minutes`);
  console.log('Check the summary above for:');
  console.log('  - Error rates (target: < 5%)');
  console.log('  - Timeout rates (target: < 10%)');
  console.log('  - p95 latency (acceptable if < 2s under stress)');
  console.log('='.repeat(60));
}
