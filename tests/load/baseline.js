/**
 * Baseline Load Test
 *
 * Purpose: Establish performance baseline under normal load conditions
 *
 * Scenario:
 * - 10 concurrent virtual users
 * - 2-minute steady state
 * - 30-second ramp up/down
 *
 * Run:
 *   k6 run tests/load/baseline.js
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
const secretsLatency = new Trend('secrets_latency_ms');
const dashboardLatency = new Trend('dashboard_latency_ms');
const vaultKeyLatency = new Trend('vault_key_latency_ms');
const apiCalls = new Counter('api_calls');

// Test configuration
export const options = {
  stages: [
    { duration: '30s', target: 10 },  // Ramp up to 10 users
    { duration: '2m', target: 10 },   // Stay at 10 users
    { duration: '30s', target: 0 },   // Ramp down to 0
  ],
  thresholds: {
    ...STANDARD_THRESHOLDS,
    secrets_latency_ms: ['p(95)<400'],
    dashboard_latency_ms: ['p(95)<500'],
    vault_key_latency_ms: ['p(95)<300'],
  },
};

// Setup function - runs once before test
export function setup() {
  if (!validateEnv()) {
    throw new Error('Environment validation failed');
  }

  console.log(`Testing against: ${BASE_URL}`);
  console.log(`Organization: ${TEST_DATA.orgId}`);
  console.log(`Project: ${TEST_DATA.projectId}`);
  console.log(`Environment: ${TEST_DATA.envId}`);

  // Verify connectivity with a simple request
  const res = http.get(`${BASE_URL}/api/billing/usage`, { headers: getHeaders() });
  if (res.status !== 200) {
    console.error(`Setup check failed: ${res.status} - ${res.body}`);
    throw new Error('Cannot connect to API - check BASE_URL and AUTH_TOKEN');
  }

  return { startTime: Date.now() };
}

// Main test function - runs for each virtual user iteration
export default function () {
  const headers = getHeaders();

  // Simulate dashboard page load
  group('Dashboard Load', () => {
    const start = Date.now();

    // Parallel requests that happen on dashboard load
    const responses = http.batch([
      ['GET', `${BASE_URL}${ENDPOINTS.projects(TEST_DATA.orgId)}`, null, { headers }],
      ['GET', `${BASE_URL}${ENDPOINTS.billingUsage}`, null, { headers }],
      ['GET', `${BASE_URL}${ENDPOINTS.vaultKey}`, null, { headers }],
    ]);

    dashboardLatency.add(Date.now() - start);
    apiCalls.add(3);

    // Check projects response
    check(responses[0], {
      'projects: status 200': (r) => r.status === 200,
      'projects: has data': (r) => {
        try {
          const body = JSON.parse(r.body);
          return Array.isArray(body.projects);
        } catch {
          return false;
        }
      },
    });
    errorRate.add(responses[0].status !== 200);

    // Check billing response
    check(responses[1], {
      'billing: status 200': (r) => r.status === 200,
    });
    errorRate.add(responses[1].status !== 200);

    // Check vault key response
    check(responses[2], {
      'vault key: status 200': (r) => r.status === 200,
    });
    errorRate.add(responses[2].status !== 200);
    vaultKeyLatency.add(responses[2].timings.duration);
  });

  sleep(0.5); // Brief pause between groups

  // Simulate secrets page load
  group('Secrets Operations', () => {
    const start = Date.now();
    const secretsUrl = `${BASE_URL}${ENDPOINTS.secrets(TEST_DATA.projectId, TEST_DATA.envId)}`;
    const res = http.get(secretsUrl, { headers });

    secretsLatency.add(Date.now() - start);
    apiCalls.add(1);

    check(res, {
      'secrets: status 200': (r) => r.status === 200,
      'secrets: response < 500ms': (r) => r.timings.duration < 500,
      'secrets: valid JSON': (r) => {
        try {
          JSON.parse(r.body);
          return true;
        } catch {
          return false;
        }
      },
    });
    errorRate.add(res.status !== 200);
  });

  sleep(0.5);

  // Simulate team page load
  group('Team Page', () => {
    const responses = http.batch([
      ['GET', `${BASE_URL}${ENDPOINTS.members(TEST_DATA.orgId)}`, null, { headers }],
      ['GET', `${BASE_URL}${ENDPOINTS.invites(TEST_DATA.orgId)}`, null, { headers }],
    ]);

    apiCalls.add(2);

    check(responses[0], {
      'members: status 200': (r) => r.status === 200,
    });
    errorRate.add(responses[0].status !== 200);

    check(responses[1], {
      'invites: status 200': (r) => r.status === 200,
    });
    errorRate.add(responses[1].status !== 200);
  });

  sleep(0.5);

  // Simulate vault key operations (happens frequently)
  group('Vault Key Fetch', () => {
    const res = http.get(`${BASE_URL}${ENDPOINTS.vaultKey}`, { headers });
    vaultKeyLatency.add(res.timings.duration);
    apiCalls.add(1);

    check(res, {
      'vault key repeated: status 200': (r) => r.status === 200,
      'vault key repeated: fast response': (r) => r.timings.duration < 200,
    });
    errorRate.add(res.status !== 200);
  });

  // Think time - simulates user reading/interacting with the page
  sleep(Math.random() * 2 + 1); // 1-3 seconds
}

// Teardown function - runs once after test
export function teardown(data) {
  const duration = (Date.now() - data.startTime) / 1000;
  console.log(`\nTest completed in ${duration.toFixed(1)} seconds`);
}
