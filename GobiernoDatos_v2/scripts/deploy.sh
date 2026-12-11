#!/usr/bin/env bash
# ==============================================================================
# Reproducible Cloud Run deployment script for Agentic Data Governance Hub v2
# Builds a SHA-tagged container image in Artifact Registry and deploys to
# Google Cloud Run without touching any existing Cloud Run service.
# ==============================================================================
set -euo pipefail

export CLOUDSDK_METRICS_ENVIRONMENT="${CLOUDSDK_METRICS_ENVIRONMENT:+$CLOUDSDK_METRICS_ENVIRONMENT }datacloud.antigravity"

PROJECT="${PROJECT:-gobiernodatos}"
REGION="${REGION:-us-central1}"
REPO="${REPO:-cloud-run-source-deploy}"
SERVICE="${SERVICE:-gobierno-datos-agent-version2}"
GCLOUD_ACCOUNT="${GCLOUD_ACCOUNT:-admin@anitaquevedo.altostrat.com}"
SERVICE_ACCOUNT="${SERVICE_ACCOUNT:-623690130665-compute@developer.gserviceaccount.com}"

GIT_SHA="$(git rev-parse --short HEAD 2>/dev/null || echo 'nogit')"
TAG_SUFFIX="$(date -u +%Y%m%d%H%M%S)"
IMAGE_TAG="${IMAGE_TAG:-${GIT_SHA}-${TAG_SUFFIX}}"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT}/${REPO}/${SERVICE}:${IMAGE_TAG}"

GCLOUD_ACCT_FLAG=()
if [[ -n "${GCLOUD_ACCOUNT}" ]]; then
  GCLOUD_ACCT_FLAG=(--account="${GCLOUD_ACCOUNT}")
fi

echo "======================================================================"
echo "🚀 Deploying ${SERVICE} to Google Cloud Run"
echo "   Project : ${PROJECT}"
echo "   Region  : ${REGION}"
echo "   Image   : ${IMAGE}"
echo "   SA      : ${SERVICE_ACCOUNT}"
echo "======================================================================"

# 1. Ensure Artifact Registry repo exists (idempotent)
gcloud artifacts repositories describe "${REPO}" \
  "${GCLOUD_ACCT_FLAG[@]}" \
  --project="${PROJECT}" \
  --location="${REGION}" >/dev/null 2>&1 || \
gcloud artifacts repositories create "${REPO}" \
  "${GCLOUD_ACCT_FLAG[@]}" \
  --project="${PROJECT}" \
  --repository-format=docker \
  --location="${REGION}" \
  --description="Cloud Run container images for ${PROJECT}"

# 2. Build & push immutable SHA-tagged image via Cloud Build
gcloud builds submit \
  "${GCLOUD_ACCT_FLAG[@]}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --tag="${IMAGE}" \
  .

# 3. Write temporary non-secret env vars file (cleaned up on exit)
TMP_ENV_FILE="$(mktemp /tmp/cloudrun-env-XXXXXX.yaml)"
trap 'rm -f "${TMP_ENV_FILE}"' EXIT

cat <<EOF > "${TMP_ENV_FILE}"
GCP_HOST_PROJECT_ID: "${PROJECT}"
GCP_LOCATION: "${REGION}"
GCP_GOVERNED_PROJECTS: "${GCP_GOVERNED_PROJECTS:-${PROJECT}}"
FIRESTORE_DATABASE: "${FIRESTORE_DATABASE:-gobierno-datos}"
GOOGLE_CLIENT_ID: "${GOOGLE_CLIENT_ID:-623690130665-scr4mmdlbqc4m646mul06sjhhd2gsa9v.apps.googleusercontent.com}"
GCP_GCLOUD_ACCOUNT: "${GCLOUD_ACCOUNT}"
ADMIN_LDAP_EMAILS: "${ADMIN_LDAP_EMAILS:-admin@anitaquevedo.altostrat.com,anitaquevedo@google.com,anitaquevedo}"
APP_MODE: "demo"
DLP_MODE: "real"
GCP_CREDENTIALS_TYPE: "ADC"
CATALOG_SYNC_ON_START: "false"
BILLING_EXPORT_TABLE: "${PROJECT}.billing.facturacion"
BQ_DATA_AGENT_ID: "${BQ_DATA_AGENT_ID:-agent_d74dd4e9-e294-4834-9b6d-a00fff8f0950}"
BQ_DATA_AGENT_PROJECT_ID: "${PROJECT}"
BQ_DATA_AGENT_LOCATION: "us"
BQ_REQUIRE_WHERE: "true"
BQ_MAX_BYTES_BILLED: "21474836480"
BQ_JOB_TIMEOUT_MS: "60000"
EOF

# 4. Deploy new Cloud Run service (does NOT modify existing gobierno-datos-agent)
gcloud run deploy "${SERVICE}" \
  "${GCLOUD_ACCT_FLAG[@]}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --image="${IMAGE}" \
  --service-account="${SERVICE_ACCOUNT}" \
  --allow-unauthenticated \
  --port=8080 \
  --memory=1Gi \
  --cpu=1 \
  --concurrency=80 \
  --session-affinity \
  --min-instances=0 \
  --max-instances=3 \
  --timeout=120 \
  --env-vars-file="${TMP_ENV_FILE}" \
  --labels="app=gobierno-datos,version=v2,managed-by=antigravity" \
  --quiet

URL="$(gcloud run services describe "${SERVICE}" \
  "${GCLOUD_ACCT_FLAG[@]}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --format='value(status.url)')"

echo ""
echo "✓ Deployed successfully!"
echo "${URL}"
echo ""
echo "Teardown commands:"
echo "  gcloud run services delete ${SERVICE} --project=${PROJECT} --region=${REGION} --quiet"
echo "  gcloud artifacts docker images delete ${IMAGE} --project=${PROJECT} --quiet"
