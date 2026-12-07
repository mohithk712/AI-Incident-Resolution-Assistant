# Phase 1: Public Datasets Guide for AI Incident Resolution Assistant

Curated, free, publicly available datasets mapped across all four ML/RAG/Agentic AI use cases.

## 1. IT Support Tickets

### 1.1 IT Service Ticket Classification Dataset
- **Source**: Kaggle
- **URL**: https://www.kaggle.com/datasets/adisongoh/it-service-ticket-classification-dataset
- **Description**: ~47,000 real-world IT helpdesk ticket narratives labeled across 8 operational categories (Hardware, Access, Storage, Purchase, Administrative rights, HR Support, Internal Project, Miscellaneous).
- **Columns**: `Document`, `Topic_group`
- **Suitability**: Clean multi-class text classification benchmark directly compatible with TF-IDF + XGBoost/LightGBM/Random Forest pipelines.

### 1.2 Customer Support Ticket Dataset (Multi-Domain IT & SaaS)
- **Source**: Kaggle
- **URL**: https://www.kaggle.com/datasets/suraj520/customer-support-ticket-dataset
- **Description**: Structured helpdesk ticket records with subject lines, full problem descriptions, ticket types, priority levels, and resolution notes.
- **Columns**: `Ticket ID`, `Ticket Subject`, `Ticket Description`, `Ticket Type`, `Ticket Priority`, `Ticket Status`, `Resolution`, `Customer Satisfaction Rating`
- **Suitability**: **Dual-Purpose** — serves both Phase 2 Ticket Classification (`Ticket Description` -> `Ticket Type`) and Phase 3/6 Solution RAG (`Resolution`).

### 1.3 Multilingual IT Support Tickets (Hugging Face)
- **Source**: Hugging Face (`Tobi-Bueck/customer-support-tickets`)
- **URL**: https://huggingface.co/datasets/Tobi-Bueck/customer-support-tickets
- **Description**: Enterprise IT helpdesk emails paired with routing queues, priority tags, and agent reply resolutions.
- **Columns**: `subject`, `body`, `answer`, `type`, `queue`, `priority`, `language`, `tag_1..tag_8`
- **Suitability**: **Dual-Purpose** — ideal for multi-class queue routing, escalation priority calibration, and response generation benchmarking.

---

## 2. Incident Management

### 2.1 Incident Management Process Enriched Event Log
- **Source**: UCI Machine Learning Repository
- **URL**: https://archive.ics.uci.edu/dataset/498/incident+management+process+enriched+event+log
- **Description**: 141,712 ServiceNow ITIL incident lifecycle events from an enterprise IT company tracking open, active, resolved, and closed transitions.
- **Columns**: `number`, `incident_state`, `priority`, `impact`, `urgency`, `category`, `subcategory`, `cmdb_ci`, `assignment_group`, `resolved_by`, `closed_code`, `reassignment_count`, `made_sla`
- **Suitability**: Gold-standard dataset for training escalation routing (`assignment_group`, `reassignment_count`, `priority`) and SLA breach prediction.

### 2.2 End-to-End IT Incident & Resolution Records
- **Source**: Kaggle (`kushagra3204/it-incident-management-dataset`) / GitHub ITSM Benchmarks
- **URL**: https://www.kaggle.com/datasets/vipulshahi/incident-response-log
- **Description**: Historical incident descriptions linked with root cause summaries, remediation notes, and closure codes.
- **Columns**: `incident_id`, `short_description`, `category`, `root_cause`, `resolution_notes`, `priority`
- **Suitability**: **Dual-Purpose** — populates the Phase 3 FAISS Vector Store and grounds Phase 5 RCA & Phase 6 Solution Agents.

---

## 3. Log Analysis

### 3.1 LogHub (Large-Scale Real-World System Log Collection)
- **Source**: GitHub (`logpai/loghub`)
- **URL**: https://github.com/logpai/loghub
- **Description**: 19 real-world production log datasets totaling 77GB+ (HDFS, Hadoop, Spark, Zookeeper, OpenStack, Linux, Apache, BGL, Thunderbird, Windows) with INFO, WARN, ERROR, and FATAL/CRITICAL entries.
- **Columns / Fields**: Timestamp, PID/Component, Log Level (`INFO`/`WARN`/`ERROR`/`FATAL`), Raw Message, plus structured CSV templates (`EventId`, `EventTemplate`).
- **Suitability**: Industry-standard benchmark for validating `log_parser.py` and `log_agent.py` against both structured and unstructured production server logs.

### 3.2 LogHub-2.0 Annotated Anomaly & Error Logs
- **Source**: Zenodo / GitHub (`logpai/loghub-2.0`)
- **URL**: https://github.com/logpai/loghub-2.0
- **Description**: Large-scale annotated extensions of Apache, Linux, OpenStack, and HDFS logs with ground-truth parsed templates and failure labels.
- **Columns**: `LineId`, `Date`, `Time`, `Level`, `Component`, `Content`, `EventId`, `EventTemplate`
- **Suitability**: Ideal for evaluating log parser accuracy, recurring error grouping, and anomaly severity ranking.

---

## 4. Root Cause Analysis (RCA)

### 4.1 AIOps Microservice Fault Injection & RCA Dataset (GAIA / MicroRCA / TrainTicket)
- **Source**: GitHub (`CloudWise-OpenSource/GAIA-DataSet` & `IntelligentDDS/Nezha`)
- **URL**: https://github.com/CloudWise-OpenSource/GAIA-DataSet
- **Description**: Multi-modal microservice production telemetry combining logs, metrics, and distributed traces paired with ground-truth injected root cause faults (CPU spike, memory OOM, network packet loss, DB connection stall).
- **Columns**: `timestamp`, `service_name`, `log_message`, `metric_value`, `fault_type` (root cause), `root_cause_service`
- **Suitability**: **Dual-Purpose** — links raw log errors directly to verified root causes for benchmarking Phase 4 Log Agent + Phase 5 RCA Agent together.

### 4.2 RCAEval — Benchmark for Root Cause Analysis in Microservices
- **Source**: GitHub / Zenodo (`phamquiluan/RCAEval`)
- **URL**: https://github.com/phamquiluan/RCAEval
- **Description**: 735 annotated production failure cases across Online Boutique, Sock Shop, and Train Ticket with synchronized metrics, logs, traces, and ground-truth root cause labels.
- **Columns**: `case_id`, `fault_category` (`cpu`, `mem`, `delay`, `loss`, `disk`, `socket`), `root_cause_indicator`, `logs.csv`, `metrics.csv`, `traces.csv`
- **Suitability**: Enables quantitative evaluation of RCA accuracy, confidence calibration, and evidence attribution across multi-service outages.

---

## Dual-Purpose Dataset Summary Matrix

| Dataset | Ticket Classification | FAISS Knowledge Base | Log Analysis | Root Cause Analysis | Escalation Routing |
|---------|----------------------|----------------------|--------------|---------------------|--------------------|
| Customer Support Ticket Dataset (Kaggle) | Yes | Yes (Resolutions) | - | Partial | Yes (Priority) |
| Multilingual IT Tickets (Hugging Face) | Yes | Yes (Agent Replies) | - | - | Yes (Queues/Priority) |
| UCI Incident Management Event Log | Partial | - | - | Partial | Yes (Reassignment/SLA) |
| LogHub / LogHub-2.0 (GitHub) | - | Partial | Yes | Yes (Anomaly Labels) | - |
| GAIA & RCAEval (GitHub) | - | Yes (Fault-to-Fix) | Yes | Yes (Ground Truth) | Yes (Severity) |
