# Jenkins CI/CD Pipeline Guide

The declarative pipeline is located at [jenkins/Jenkinsfile](../jenkins/Jenkinsfile).

---

## How to Set Up and Use Jenkins

### Step 1: Start Jenkins (Docker Option)
If you want to run Jenkins locally using Docker (with access to Docker builds):
```powershell
docker run -d --name smart_supermarket_jenkins `
  -p 8080:8080 -p 50000:50000 `
  -v jenkins_home:/var/jenkins_home `
  -v /var/run/docker.sock:/var/run/docker.sock `
  jenkins/jenkins:lts-jdk17
```
Get the initial admin unlock password:
```powershell
docker exec smart_supermarket_jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```
Open **[http://localhost:8080](http://localhost:8080)**, paste the password, and click **Install suggested plugins**.

### Step 2: Install Required Tools & Plugins
In **Manage Jenkins → Plugins → Available plugins**, ensure these are installed:
- **Pipeline**
- **Git**
- **Docker Pipeline**
- **Credentials Binding**

On the Jenkins agent/container, make sure `node` (v22+), `npm`, `docker`, and `kubectl` are installed (plus `trivy` optionally for image scanning).

### Step 3: Add Required Jenkins Credentials
Go to **Manage Jenkins → Credentials → System → Global credentials → Add Credentials** and create:
1. `container-registry-creds` — **Username with password** (your Docker Hub or GitHub Container Registry `ghcr.io` username and token).
2. `kubeconfig-staging` — **Secret file** (kubeconfig for your Minikube/kind or staging cluster).
3. `kubeconfig-prod` — **Secret file** (kubeconfig for your production Kubernetes cluster).

*(Never store passwords or tokens directly inside `jenkins/Jenkinsfile`.)*

### Step 4: Update Registry Name & Create the Pipeline Job
1. In [jenkins/Jenkinsfile](../jenkins/Jenkinsfile), update `REGISTRY = 'ghcr.io/example'` to your own Docker Hub or GHCR namespace (and match it in `k8s/base/`).
2. In Jenkins, click **New Item** → enter name `smart-supermarket-cicd` → select **Pipeline** → **OK**.
3. Under **Pipeline**:
   - **Definition:** `Pipeline script from SCM`
   - **SCM:** `Git` → enter your GitHub repository URL and branch (`*/main`).
   - **Script Path:** `jenkins/Jenkinsfile`
4. Click **Save**, then click **Build Now**.

---

## Pipeline Stages Explained

1. **Checkout:** Pulls the latest commit from GitHub.
2. **Install Dependencies:** Runs `npm ci` in `backend/`, `store-website/`, and `owner-website/`, plus `npx prisma generate`.
3. **Validate & Test (Parallel):**
   - Backend syntax checks (`node --check`), `npx prisma validate`, and `npm test`
   - Store Website `npm test && npm run build`
   - Owner Website `npm test && npm run build`
4. **Build Docker Images:** Builds `smart-supermarket-backend`, `smart-supermarket-store`, and `smart-supermarket-owner` tagged by Git commit SHA.
5. **Vulnerability Scan:** Scans built images with `trivy` when available on the Jenkins agent.
6. **Push Images to Registry:** Authenticates via `withCredentials` (`container-registry-creds`) and pushes images.
7. **Deploy to Staging (`k8s/overlays/local`):** Uses `kubeconfig-staging` and verifies rollout health.
8. **Deploy to Production (`k8s/overlays/cloud`):** Runs on `main` branch after manual **Approve Production Kubernetes Deployment?** confirmation, using `kubeconfig-prod`.

---

## Rollback Procedure
If a deployment fails or introduces an issue in Kubernetes, roll back immediately:
```bash
kubectl -n smart-supermarket rollout undo deployment/supermarket-backend
kubectl -n smart-supermarket rollout undo deployment/store-website
kubectl -n smart-supermarket rollout undo deployment/owner-website
```
