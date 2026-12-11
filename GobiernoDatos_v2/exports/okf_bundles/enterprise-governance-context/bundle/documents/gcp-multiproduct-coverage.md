---
type: Knowledge Base
title: GCP Multi-Product & SDP Discovery Snapshot (gobiernodatos)
description: 'Live read-only product coverage snapshot for gobiernodatos: BigQuery,
  Cloud Storage, Cloud SQL, Vertex AI Datasets/Tuning Jobs, Secret Manager metadata,
  and SDP profiles.'
tags:
- governance
- sdp
- multi-product
- gcp
status: draft
generated:
  by: knowledge-studio-v2
  at: '2026-12-03T04:10:53Z'
sources:
- id: gcp-sdp-live
  resource: gcp://projects/gobiernodatos/locations/us-central1/discovery
  title: Live GCP & SDP Discovery scan of gobiernodatos
extra:
  resource:
    parent: documents
---
# GCP Multi-Product & SDP Discovery Snapshot (`gobiernodatos`)

- **Scanned At:** `2026-12-03T04:10:53Z`[^gcp-sdp-live]
- **Total Resources Discovered:** `58`
- **Active SDP Products:** `5/6` (`4` discovery config(s))

## Product Coverage Matrix

| Product | SDP Discovery | Total Profiles | Total Resources | Notes |
| :--- | :--- | :--- | :--- | :--- |
| BigQuery | `ENABLED` | `40` | `48` | 17 dataset(s) |
| Cloud SQL | `ENABLED` | `0` | `0` | Instancias gestionadas (PG / MySQL) |
| Cloud Storage | `ENABLED` | `10` | `10` | Buckets (PDFs, DOCX, CSV, JSON, MD) |
| Vertex AI Datasets | `ENABLED` | `0` | `0` | Región us-central1 |
| Vertex AI Tuning Job | `ENABLED` | `0` | `0` | Supervised tuning jobs (us-central1) |
| Secrets (Secret Manager) | `DISABLED` | `0` | `0` | Solo metadatos (Zero-Secret Read) |
| Knowledge Catalog | `ENABLED` | `12` | `2` | 1 entry group(s) · 1 glosario(s) · 4 doc(s) · 8 término(s) OKF |

## Cloud Storage Buckets Discovered
- `gs://623690130665-us-central1-cloudbuild-logs` (US-CENTRAL1, STANDARD, UBLA: `True`)
- `gs://gcf-v2-sources-623690130665-us-central1` (US-CENTRAL1, STANDARD, UBLA: `True`)
- `gs://gcf-v2-uploads-623690130665.us-central1.cloudfunctions.appspot.com` (US-CENTRAL1, STANDARD, UBLA: `True`)
- `gs://gobiernodatos-code` (US-CENTRAL1, STANDARD, UBLA: `True`)
- `gs://gobiernodatos-lab01-dataflow-temp` (US-CENTRAL1, STANDARD, UBLA: `True`)
- `gs://gobiernodatos-scan` (US-CENTRAL1, STANDARD, UBLA: `True`)
- `gs://gobiernodatos_cloudbuild` (US, STANDARD, UBLA: `True`)
- `gs://lakehouse-clean` (US, STANDARD, UBLA: `True`)
- `gs://lakehouse-quarantine` (US, STANDARD, UBLA: `True`)
- `gs://run-sources-gobiernodatos-us-central1` (US-CENTRAL1, STANDARD, UBLA: `True`)

## SDP File Store Data Profiles (Sample)
- `gs://gobiernodatos_cloudbuild` — sensitivity: `SENSITIVITY_MODERATE`, risk: `RISK_UNKNOWN`
- `gs://lakehouse-quarantine` — sensitivity: `SENSITIVITY_LOW`, risk: `RISK_LOW`
- `gs://lakehouse-clean` — sensitivity: `SENSITIVITY_LOW`, risk: `RISK_LOW`
- `gs://gobiernodatos-code` — sensitivity: `SENSITIVITY_HIGH`, risk: `RISK_MODERATE`
- `gs://gcf-v2-sources-623690130665-us-central1` — sensitivity: `SENSITIVITY_MODERATE`, risk: `RISK_UNKNOWN`
- `gs://run-sources-gobiernodatos-us-central1` — sensitivity: `SENSITIVITY_MODERATE`, risk: `RISK_UNKNOWN`
- `gs://623690130665-us-central1-cloudbuild-logs` — sensitivity: `SENSITIVITY_LOW`, risk: `RISK_LOW`
- `gs://gcf-v2-uploads-623690130665.us-central1.cloudfunctions.appspot.com` — sensitivity: `SENSITIVITY_LOW`, risk: `RISK_LOW`
- `gs://gobiernodatos-lab01-dataflow-temp` — sensitivity: `SENSITIVITY_LOW`, risk: `RISK_LOW`
- `gs://gobiernodatos-scan` — sensitivity: `SENSITIVITY_MODERATE`, risk: `RISK_LOW`

[^gcp-sdp-live]: Live read-only API scan of project `gobiernodatos` at `2026-12-03T04:10:53Z`.
