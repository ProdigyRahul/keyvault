/**
 * Smoke Test
 *
 * Purpose: Quick verification that the test scripts work
 *
 * This test runs with minimal load (1-2 users, 30 seconds)
 * to verify connectivity and basic functionality.
 *
 * Run:
 *   k6 run tests/load/smoke.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('errors');

// Minimal smoke test configuration
export const options = {
  vus: 2,           // Just 2 virtual users
  duration: '30s',  // 30 seconds
  thresholds: {
    http_req_duration: ['p(95)<2000'],  // Relaxed for smoke test
    http_req_failed: ['rate<0.5'],       // Allow some failures
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export function setup() {
  console.log('='.repeat(50));
  console.log('SMOKE TEST - Quick verification');
  console.log('='.repeat(50));
  console.log(`Target: ${BASE_URL}`);
  console.log(`VUs: ${options.vus}`);
  console.log(`Duration: ${options.duration}`);
  console.log('='.repeat(50));

  // Quick connectivity check
  const res = http.get(`${BASE_URL}/api/health`, { timeout: '10s' });
  console.log(`Health check: ${res.status}`);

  return { startTime: Date.now() };
}

export default function () {
  // Test public endpoints that don't require auth

  // 1. Health endpoint (if exists)
  const healthRes = http.get(`${BASE_URL}/api/health`);
  check(healthRes, {
    'health: responds': (r) => r.status !== 0,
  });

  sleep(0.5);

  // 2. Auth status (returns 401 but should respond)
  const authRes = http.get(`${BASE_URL}/api/auth/get-session`);
  check(authRes, {
    'auth: responds': (r) => r.status !== 0,
    'auth: expected status': (r) => r.status === 200 || r.status === 401,
  });
  errorRate.add(authRes.status === 0);

  sleep(0.5);

  // 3. Billing usage (will 401 but tests connectivity)
  const billingRes = http.get(`${BASE_URL}/api/billing/usage`);
  check(billingRes, {
    'billing: responds': (r) => r.status !== 0,
    'billing: expected status': (r) => r.status === 200 || r.status === 401,
  });
  errorRate.add(billingRes.status === 0);

  sleep(1);
}

export function teardown(data) {
  const duration = (Date.now() - data.startTime) / 1000;
  console.log('\n' + '='.repeat(50));
  console.log('SMOKE TEST COMPLETE');
  console.log(`Duration: ${duration.toFixed(1)}s`);
  console.log('='.repeat(50));
  console.log('If you see green checks, the test infrastructure works!');
  console.log('Next: Set up AUTH_TOKEN and run baseline.js');
  console.log('='.repeat(50));
}
