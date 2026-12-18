# Registry cost (task #49), measured 2026-12-18
- Kontor image: 326 MB (v0.24.x), lives on GHCR only; CI builds from public ECR copies. No Azure registry involved.
- Azure ACR globalcr01 (Basic, rg global-utils): 7.98 GB of the 10 GB included storage (80%). Repos: metrion-ingest/viewer, network-visualizer, nutrilens, nutrilens-ai-server, portfolio-jobs, portfolio-webpage, mirror/node, mirror/postgres.
- Still in use: 6 running VPS containers pull from it (metrion, netviz, nutrilens compose files), release.yml of metrion/nutrilens/portfolio push to it. So it cannot be removed without moving those three apps to GHCR.
- VPS Docker: 20.7 GB images, 5.7 GB reclaimable (unused tags). Pruning needs care: blue-green keeps the previous tag for rollback.
- Next (needs approval, deletes data): purge old ACR tags (keep last 3 per repo) to stay under 10 GB; later migrate those apps to GHCR like Kontor and delete the ACR.
