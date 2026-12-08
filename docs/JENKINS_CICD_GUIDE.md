# Jenkins CI/CD Pipeline Guide

The declarative pipeline is located at [jenkins/Jenkinsfile](../jenkins/Jenkinsfile).

## Pipeline Stages
1. **Checkout:** Pulls source from GitHub.
2. **Install Dependencies:** Runs `npm ci` in `backend`, `store-website`, `owner-website` and generates Prisma client.
3. **Validate & Test (Parallel):**
   - Backend syntax checks (`node --check`), `npx prisma validate`, and `npm test`
   - Store Website `npm test && npm run build`
   - Owner Website `npm test && npm run build`
4. **Build Docker Images:** Builds `smart-supermarket-backend`, `smart-supermarket-store`, and `smart-supermarket-owner` tagged by Git commit SHA.
5. **Vulnerability Scan:** Scans built images with `trivy` when available on the Jenkins agent.
6. **Push Images to Registry:** Authenticates via Jenkins `withCredentials` (`container-registry-creds`)—no plaintext tokens in `Jenkinsfile`.
7. **Deploy to Staging (`k8s/overlays/local`):** Uses `kubeconfig-staging` credential and waits for rollout health.
8. **Deploy to Production (`k8s/overlays/cloud`):** Runs on `main` branch after manual `input` approval using `kubeconfig-prod`.

## Required Jenkins Credentials
- `container-registry-creds` (Username with password)
- `kubeconfig-staging` (Secret file)
- `kubeconfig-prod` (Secret file)
