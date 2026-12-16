# Load Testing

Performance and stress testing for KeyVault using [k6](https://k6.io/).

## Prerequisites

### Install k6

```bash
# macOS
brew install k6

# Linux
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6

# Windows
choco install k6
```

### Set Up Test Environment

1. **Create test data** in your staging/preview environment:
   - Create a test organization
   - Create a test project with at least one environment
   - Add a few test secrets

2. **Get your session token**:
   - Log in to the app in your browser
   - Open DevTools > Application > Cookies
   - Copy the value of `better-auth.session_token`

3. **Set environment variables**:

```bash
export BASE_URL="https://your-preview-url.vercel.app"
export AUTH_TOKEN="your-session-token-here"
export ORG_ID="your-test-org-id"
export PROJECT_ID="your-test-project-id"
export ENV_ID="your-test-environment-id"
```

## Test Scripts

### Baseline Test (`baseline.js`)

Establishes performance baseline under normal conditions.

- **Users**: 10 concurrent
- **Duration**: ~3 minutes
- **Purpose**: Verify acceptable performance under expected load

```bash
k6 run tests/load/baseline.js
```

**Expected Results**:
- p95 latency < 500ms
- Error rate < 1%
- All endpoints responding

### Stress Test (`stress.js`)

Finds the breaking point of the system.

- **Users**: Ramps to 100 concurrent
- **Duration**: ~13 minutes
- **Purpose**: Identify maximum capacity and failure modes

```bash
k6 run tests/load/stress.js
```

**Expected Results**:
- System degrades gracefully
- Errors are rate-limit responses (429), not crashes
- Recovery after load decreases

### Spike Test (`spike.js`)

Tests sudden traffic bursts.

- **Pattern**: 10 users -> 100 users -> 10 users
- **Duration**: ~5 minutes
- **Purpose**: Simulate viral traffic or launch day

```bash
k6 run tests/load/spike.js
```

**Expected Results**:
- System handles spike with rate limiting
- Fast recovery after spike subsides
- No persistent errors after recovery

### Soak Test (`soak.js`)

Tests stability over extended periods.

- **Users**: 20 concurrent
- **Duration**: ~30 minutes
- **Purpose**: Detect memory leaks, connection pool exhaustion

```bash
k6 run tests/load/soak.js
```

**Expected Results**:
- Consistent latency throughout (early vs late)
- No increasing error rates
- No timeouts appearing over time

## Understanding Results

### Key Metrics

| Metric | Description | Target |
|--------|-------------|--------|
| `http_req_duration` | Request latency | p95 < 500ms (baseline) |
| `http_req_failed` | Error rate | < 1% (baseline), < 5% (stress) |
| `http_reqs` | Throughput | > 10 req/s |
| `secrets_latency_ms` | Secrets endpoint | p95 < 400ms |
| `vault_key_latency_ms` | Vault key endpoint | p95 < 300ms |

### Reading k6 Output

```
     data_received..................: 1.2 MB  40 kB/s
     data_sent......................: 234 kB  7.8 kB/s
     http_req_duration..............: avg=245ms min=89ms max=1.2s p(90)=380ms p(95)=456ms
     ✓ http_req_failed..............: 0.00%   ✓ 0       ✗ 1234
```

- Green `✓` = threshold passed
- Red `✗` = threshold failed
- Check p95 and p99 for realistic performance expectations

## Vercel-Specific Considerations

### Cold Starts

Serverless functions may have cold starts of 1-3 seconds. The baseline test warms up the functions before measuring.

### Connection Limits

Vercel Pro has 1000 concurrent function executions. Stress tests approaching this limit may see 503 responses.

### Rate Limiting

KeyVault uses Upstash Redis for rate limiting. During stress tests, you may see legitimate 429 responses - this is expected and healthy.

### Database Connection Pooling

Ensure your `DATABASE_URL` uses Supabase's transaction pooler (port 6543):
```
postgresql://user:pass@host.supabase.co:6543/postgres?pgbouncer=true
```

## Running Against Different Environments

### Local Development
```bash
export BASE_URL="http://localhost:3000"
k6 run tests/load/baseline.js
```

### Preview/Staging
```bash
export BASE_URL="https://keyvault-git-preview-branch.vercel.app"
k6 run tests/load/baseline.js
```

### Production (be careful!)
```bash
# Only run baseline with low VUs against production
export BASE_URL="https://keyvault.space"
k6 run --vus 5 --duration 1m tests/load/baseline.js
```

## Recommended Test Sequence

Before production launch:

1. **Baseline** - Verify normal performance (~3 min)
2. **Stress** - Find capacity limits (~13 min)
3. **Spike** - Test burst handling (~5 min)
4. **Soak** - Check long-term stability (~30 min)
5. Fix any issues found
6. Re-run baseline to confirm fixes

## Troubleshooting

### "Environment validation failed"

Missing required environment variables. Set all of:
- `AUTH_TOKEN`
- `ORG_ID`
- `PROJECT_ID`
- `ENV_ID`

### All requests returning 401

Your session token has expired. Get a fresh one from the browser.

### High error rate on baseline

Check:
1. Is the app deployed and accessible?
2. Is the database online?
3. Are there existing errors in Vercel logs?

### Timeouts during stress test

This is expected at high load. Check if:
- Errors are graceful (503, 429) vs crashes (500)
- System recovers after load decreases
- Database connections aren't exhausted

## CI Integration (Future)

For automated testing in CI, you can use k6 Cloud or run headless:

```yaml
# GitHub Actions example
- name: Run k6 load test
  uses: grafana/k6-action@v0.3.0
  with:
    filename: tests/load/baseline.js
  env:
    BASE_URL: ${{ secrets.STAGING_URL }}
    AUTH_TOKEN: ${{ secrets.TEST_AUTH_TOKEN }}
    ORG_ID: ${{ secrets.TEST_ORG_ID }}
    PROJECT_ID: ${{ secrets.TEST_PROJECT_ID }}
    ENV_ID: ${{ secrets.TEST_ENV_ID }}
```
