/**
 * k6 Load Testing Configuration
 *
 * Environment variables required:
 * - BASE_URL: The target URL (e.g., https://keyvault-preview.vercel.app)
 * - AUTH_TOKEN: Valid session token from better-auth
 * - ORG_ID: Test organization ID
 * - PROJECT_ID: Test project ID
 * - ENV_ID: Test environment ID
 */

// Base configuration
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Authentication headers
export function getHeaders() {
  const token = __ENV.AUTH_TOKEN;
  if (!token) {
    console.warn('AUTH_TOKEN not set - requests will be unauthenticated');
  }

  return {
    'Content-Type': 'application/json',
    'Cookie': token ? `better-auth.session_token=${token}` : '',
  };
}

// Test data IDs
export const TEST_DATA = {
  orgId: __ENV.ORG_ID || '',
  projectId: __ENV.PROJECT_ID || '',
  envId: __ENV.ENV_ID || '',
};

// Validate required environment variables
export function validateEnv() {
  const required = ['AUTH_TOKEN', 'ORG_ID', 'PROJECT_ID', 'ENV_ID'];
  const missing = required.filter(key => !__ENV[key]);

  if (missing.length > 0) {
    console.error(`Missing required environment variables: ${missing.join(', ')}`);
    console.error('Set them before running: export AUTH_TOKEN="..." ORG_ID="..." etc.');
    return false;
  }
  return true;
}

// Standard thresholds for all tests
export const STANDARD_THRESHOLDS = {
  http_req_duration: ['p(95)<500', 'p(99)<1000'],  // 95% < 500ms, 99% < 1s
  http_req_failed: ['rate<0.01'],                   // Error rate < 1%
  http_reqs: ['rate>10'],                           // At least 10 req/s throughput
};

// Relaxed thresholds for stress tests (expect some degradation)
export const STRESS_THRESHOLDS = {
  http_req_duration: ['p(95)<2000', 'p(99)<5000'],  // Allow slower responses
  http_req_failed: ['rate<0.05'],                    // Allow up to 5% errors
  http_reqs: ['rate>5'],                             // Lower throughput acceptable
};

// API endpoints used in tests
export const ENDPOINTS = {
  // Dashboard endpoints
  projects: (orgId) => `/api/projects?organizationId=${orgId}`,
  billingUsage: '/api/billing/usage',
  vaultKey: '/api/vault/get-wrapped-key',
  auditLog: (orgId) => `/api/organizations/${orgId}/audit-log`,

  // Secrets endpoints
  secrets: (projectId, envId) => `/api/secrets?projectId=${projectId}&environmentId=${envId}`,

  // Team endpoints
  members: (orgId) => `/api/organizations/${orgId}/members`,
  invites: (orgId) => `/api/organizations/${orgId}/invites`,

  // Project key endpoints
  keyShares: (projectId) => `/api/projects/${projectId}/key-shares/mine`,
};
