/**
 * Soak Test
 *
 * Purpose: Test system stability over extended periods
 *
 * Scenario:
 * - Moderate load: 20 concurrent users
 * - Extended duration: 30 minutes
 * - Consistent traffic pattern
 *
 * This reveals:
 * - Memory leaks
 * - Connection pool exhaustion
 * - Database connection issues
 * - Gradual performance degradation
 *
 * Run:
 *   k6 run tests/load/soak.js
 *
 * Note: This test takes 30+ minutes. Run it when you can monitor.
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import {
  BASE_URL,
  getHeaders,
  TEST_DATA,
  validateEnv,
  STANDARD_THRESHOLDS,
  ENDPOINTS,
} from './config.js';

// Custom metrics
const errorRate = new Rate('errors');
const earlyLatency = new Trend('early_latency_ms');  // First 5 minutes
const lateLatency = new Trend('late_latency_ms');    // Last 5 minutes
const apiCalls = new Counter('api_calls');

// Soak test configuration
export const options = {
  stages: [
    { duration: '2m', target: 20 },   // Ramp up
    { duration: '26m', target: 20 },  // Steady state (soak period)
    { duration: '2m', target: 0 },    // Ramp down
  ],
  thresholds: {
    ...STANDARD_THRESHOLDS,
    // Late latency should be similar to early latency (no degradation)
    early_latency_ms: ['p(95)<500'],
    late_latency_ms: ['p(95)<600'],  // Allow 20% degradation max
  },
};

export function setup() {
  if (!validateEnv()) {
    throw new Error('Environment validation failed');
  }

  console.log('='.repeat(60));
  console.log('SOAK TEST - Extended stability test');
  console.log('='.repeat(60));
  console.log(`Target: ${BASE_URL}`);
  console.log(`VUs: 20 concurrent`);
  console.log(`Duration: 30 minutes`);
  console.log('');
  console.log('Monitoring for:');
  console.log('  - Memory leaks');
  console.log('  - Connection pool exhaustion');
  console.log('  - Performance degradation over time');
  console.log('='.repeat(60));

  return { startTime: Date.now() };
}

// Determine if we're in early or late phase
function getPhase(elapsedMs) {
  const minutes = elapsedMs / 60000;
  if (minutes < 5) return 'early';
  if (minutes > 25) return 'late';
  return 'middle';
}

export default function (data) {
  const headers = getHeaders();
  const elapsed = Date.now() - data.startTime;
  const phase = getPhase(elapsed);

  // Standard dashboard flow
  group('Dashboard', () => {
    const start = Date.now();

    const responses = http.batch([
      ['GET', `${BASE_URL}${ENDPOINTS.projects(TEST_DATA.orgId)}`, null, { headers }],
      ['GET', `${BASE_URL}${ENDPOINTS.billingUsage}`, null, { headers }],
      ['GET', `${BASE_URL}${ENDPOINTS.vaultKey}`, null, { headers }],
    ]);

    const latency = Date.now() - start;
    apiCalls.add(3);

    // Track latency by phase
    if (phase === 'early') {
      earlyLatency.add(latency);
    } else if (phase === 'late') {
      lateLatency.add(latency);
    }

    responses.forEach((res) => {
      errorRate.add(res.status !== 200);
    });

    check(responses[0], {
      'projects: status 200': (r) => r.status === 200,
    });
  });

  sleep(1);

  // Secrets operations
  group('Secrets', () => {
    const start = Date.now();
    const res = http.get(
      `${BASE_URL}${ENDPOINTS.secrets(TEST_DATA.projectId, TEST_DATA.envId)}`,
      { headers }
    );

    const latency = Date.now() - start;
    apiCalls.add(1);

    if (phase === 'early') {
      earlyLatency.add(latency);
    } else if (phase === 'late') {
      lateLatency.add(latency);
    }

    errorRate.add(res.status !== 200);

    check(res, {
      'secrets: status 200': (r) => r.status === 200,
      'secrets: valid response': (r) => {
        try {
          JSON.parse(r.body);
          return true;
        } catch {
          return false;
        }
      },
    });
  });

  sleep(1);

  // Team data
  group('Team', () => {
    const responses = http.batch([
      ['GET', `${BASE_URL}${ENDPOINTS.members(TEST_DATA.orgId)}`, null, { headers }],
      ['GET', `${BASE_URL}${ENDPOINTS.invites(TEST_DATA.orgId)}`, null, { headers }],
    ]);

    apiCalls.add(2);

    responses.forEach((res) => {
      errorRate.add(res.status !== 200);
    });
  });

  sleep(1);

  // Vault key (simulates page navigation)
  group('Navigation', () => {
    const res = http.get(`${BASE_URL}${ENDPOINTS.vaultKey}`, { headers });
    apiCalls.add(1);
    errorRate.add(res.status !== 200);
  });

  // Realistic think time
  sleep(Math.random() * 3 + 2); // 2-5 seconds
}

export function teardown(data) {
  const duration = (Date.now() - data.startTime) / 1000;
  console.log('\n' + '='.repeat(60));
  console.log('SOAK TEST COMPLETE');
  console.log('='.repeat(60));
  console.log(`Total duration: ${(duration / 60).toFixed(1)} minutes`);
  console.log('');
  console.log('Compare these metrics:');
  console.log('  - early_latency_ms: First 5 minutes performance');
  console.log('  - late_latency_ms: Last 5 minutes performance');
  console.log('');
  console.log('Signs of healthy soak test:');
  console.log('  1. late_latency similar to early_latency (no degradation)');
  console.log('  2. Consistent error rate throughout');
  console.log('  3. No timeouts appearing late in the test');
  console.log('');
  console.log('Signs of problems:');
  console.log('  1. late_latency >> early_latency (memory leak/pool exhaustion)');
  console.log('  2. Increasing errors over time');
  console.log('  3. Timeouts appearing after extended running');
  console.log('='.repeat(60));
}
