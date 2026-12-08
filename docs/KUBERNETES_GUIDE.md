# Kubernetes Deployment Guide

## Manifest Structure
- `k8s/base/`:
  - `namespace.yaml` (`smart-supermarket`)
  - `configmap.yaml` (`ENABLE_SCHEDULER=false` so scheduled jobs run via `CronJob` rather than duplicate pods)
  - `secret.example.yaml` (Template only — never commit real secrets)
  - `mysql-statefulset.yaml` (MySQL 8 StatefulSet + 10Gi `PersistentVolumeClaim` + readiness/liveness probes)
  - `backend-deployment.yaml` (RollingUpdate, `terminationGracePeriodSeconds: 30`, startup/readiness/liveness probes, `ClientIP` session affinity for Socket.IO, HPA 2–5 replicas)
  - `frontends-deployment.yaml` (`store-website` & `owner-website` Deployments + Services)
  - `cronjobs.yaml` (hourly `expiry-and-stock-scan` using `JobLock` + daily `mysql-daily-backup` `mysqldump` to PVC)
  - `ingress.yaml` (`store.example.com`, `owner.example.com`, `api.example.com` with sticky session annotations)
- `k8s/overlays/local/` (Minikube / kind NodePorts `30050`, `30073`, `30074`)
- `k8s/overlays/cloud/` (Production TLS + `cert-manager` overlay)

## Deployment Steps (Local Minikube / kind)
1. Create the runtime Secret (never store plaintext secrets in Git):
   ```bash
   kubectl create namespace smart-supermarket
   kubectl -n smart-supermarket create secret generic supermarket-secrets \
     --from-literal=MYSQL_USER=supermarket_user \
     --from-literal=MYSQL_PASSWORD='<STRONG_DB_PASSWORD>' \
     --from-literal=MYSQL_ROOT_PASSWORD='<STRONG_ROOT_PASSWORD>' \
     --from-literal=DATABASE_URL='mysql://supermarket_user:<STRONG_DB_PASSWORD>@mysql-0.mysql:3306/smart_supermarket' \
     --from-literal=JWT_SECRET='<64_CHAR_RANDOM_SECRET>' \
     --from-literal=GEMINI_API_KEY='<OPTIONAL_GEMINI_KEY>'
   ```
2. Apply manifests:
   ```bash
   kubectl apply -k k8s/overlays/local
   ```
3. Verify pods & rollout:
   ```bash
   kubectl -n smart-supermarket get pods,svc,hpa
   kubectl -n smart-supermarket rollout status deployment/supermarket-backend
   ```

## Rollback & Database Recovery
- **Application rollback:** `kubectl -n smart-supermarket rollout undo deployment/supermarket-backend`
- **Database restore:** Restore from `/backups/backup_*.sql` stored on `mysql-backup-pvc` via `mysql -h mysql-0.mysql -u root -p"$MYSQL_ROOT_PASSWORD" smart_supermarket < backup.sql`.
