# 🌆 Smart City Data Engineering Platform

<p align="center">
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white"/>
  <img src="https://img.shields.io/badge/Apache_Kafka-231F20?style=for-the-badge&logo=apachekafka&logoColor=white"/>
  <img src="https://img.shields.io/badge/Apache_Airflow-017CEE?style=for-the-badge&logo=apacheairflow&logoColor=white"/>
  <img src="https://img.shields.io/badge/Databricks-FF3621?style=for-the-badge&logo=databricks&logoColor=white"/>
  <img src="https://img.shields.io/badge/PySpark-E25A1C?style=for-the-badge&logo=apachespark&logoColor=white"/>
  <img src="https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black"/>
</p>

<p align="center">
  **A real-time data engineering platform for monitoring urban traffic, weather, and air quality in Hyderabad.**
</p>

<p align="center">
  <a href="https://smart-city-data-engineering.vercel.app/">🌐 Live Dashboard</a> •
  <a href="https://smart-city-data-engineering.onrender.com/health">💚 API Health</a> •
  <a href="https://github.com/Bmanoj93/Smart-City-Data-Engineering">💻 GitHub Repository</a>
</p>

---

## 📌 Project Overview

The Smart City Data Engineering Platform collects, processes, stores, and visualizes urban data to provide insights into Hyderabad's traffic conditions, weather patterns, and air quality.

The project implements a modern data engineering architecture using Apache Kafka, Apache Airflow, Databricks, PySpark, Delta Lake, FastAPI, and React.

### 🎯 Key Objectives

- Collect real-time and simulated smart-city data.
- Stream events through Apache Kafka.
- Orchestrate data workflows using Apache Airflow.
- Process data through Bronze, Silver, and Gold layers.
- Build analytics-ready datasets in Databricks.
- Display insights through an interactive dashboard.
- Implement role-based pipeline access control.

---

## 🏗️ Architecture

```text
       DATA SOURCES
  ┌────────┬────────┬────────┐
  │ Traffic│ Weather│ Air    │
  │        │        │ Quality│
  └────────┴────────┴────────┘
              │
              ▼
       PYTHON INGESTION
              │
              ▼
       APACHE KAFKA
  ┌───────────┼───────────┐
  │           │           │
Traffic    Weather    Air Quality
 Topic      Topic       Topic
  └───────────┼───────────┘
              │
              ▼
       APACHE AIRFLOW
       Workflow Orchestration
              │
              ▼
          DATABRICKS
       PYSPARK + DELTA
              │
      ┌───────┼───────┐
      ▼       ▼       ▼
    BRONZE  SILVER   GOLD
              │
              ▼
       DATABRICKS SQL
          WAREHOUSE
              │
              ▼
          FASTAPI
              │
              ▼
        REACT DASHBOARD
```

---

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Programming | Python, SQL, JavaScript |
| Streaming | Apache Kafka |
| Orchestration | Apache Airflow |
| Processing | Databricks, PySpark |
| Storage | Delta Lake, PostgreSQL |
| Backend | FastAPI |
| Frontend | React, Vite |
| Infrastructure | Docker, Docker Compose |
| Deployment | Vercel, Render |

---

## ⚡ Data Engineering Pipeline

### 🥉 Bronze Layer
- Ingests raw events from Kafka.
- Stores incoming smart-city data.
- Maintains the raw data foundation.

### 🥈 Silver Layer
- Cleans and transforms raw data.
- Handles data quality and standardization.
- Creates structured traffic, weather, and air-quality datasets.

### 🥇 Gold Layer
- Generates analytics-ready datasets.
- Calculates aggregated smart-city metrics.
- Supplies data for dashboard visualization.

### 📊 Databricks Tables

**Catalog:** `smartcity_catalog`

**Schema:** `smartcity`

- `bronze_smartcity_events`
- `silver_traffic`
- `silver_weather`
- `silver_air_quality`
- `gold_traffic_analytics`
- `gold_weather_analytics`
- `gold_air_quality_analytics`
- `gold_smartcity_summary`

---

## 🔄 Apache Airflow Orchestration

Apache Airflow manages the pipeline execution and triggers the Databricks workflow.

| Component | Configuration |
|---|---|
| DAG ID | `smartcity_pipeline` |
| DAG File | `dags/smartcity_pipeline_dag.py` |
| Task | `trigger_and_monitor_databricks_job` |
| Databricks Job | `SmartCity_Data_Pipeline` |
| Job ID | `282951840913042` |
| Local Airflow UI | `http://localhost:8080` |

**Workflow:**

1. Airflow triggers the Databricks job.
2. Databricks processes Kafka data.
3. Bronze, Silver, and Gold tables are updated.
4. Airflow monitors the Databricks job execution.

---

## 📡 Apache Kafka

Kafka is used for streaming smart-city events.

**Kafka Topics:**

- `traffic_data`
- `weather_data`
- `air_quality_data`

Kafka runs locally using Docker Compose in this deployment.

---

## 📊 Dashboard Features

- 🚦 Live traffic monitoring
- 🌤️ Weather monitoring
- 🌫️ Air quality monitoring
- 🗺️ Hyderabad location visualization
- 📈 Analytics dashboards
- ⚙️ Data pipeline status monitoring
- 🔐 User authentication and access management

---

## 🔐 Authentication & Access Control

The application implements role-based access control.

| User Role | Permissions |
|---|---|
| Admin / Owner | Manage users, approve requests, grant or revoke access, trigger pipeline |
| Approved Member | View dashboard and trigger pipeline when permission is granted |
| Public Visitor | View dashboard and monitoring data |

Users without pipeline permission can request access from the administrator.

---

## 🌐 Deployment

| Service | Deployment |
|---|---|
| React Frontend | Vercel |
| FastAPI Backend | Render |
| Databricks Job | Databricks Cloud |
| Apache Kafka | Local Docker |
| Apache Airflow | Local Docker |
| PostgreSQL Authentication | Neon PostgreSQL |

**Live Links**

- 🌐 Dashboard: https://smart-city-data-engineering.vercel.app/
- 💚 Backend Health: https://smart-city-data-engineering.onrender.com/health
- 💻 Repository: https://github.com/Bmanoj93/Smart-City-Data-Engineering

> Note: The frontend and backend are publicly deployed. Kafka and Airflow run locally in the current setup. The Databricks job is cloud-hosted.

---

## 🚀 Run Locally

### 1. Clone Repository

```bash
git clone https://github.com/Bmanoj93/Smart-City-Data-Engineering.git
cd Smart-City-Data-Engineering
```

### 2. Create Python Environment

```powershell
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

### 3. Start Docker Services

```bash
docker compose up -d
docker compose ps
```

### 4. Start Backend

```powershell
.\venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

### 5. Start Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

### 6. Open Applications

| Application | URL |
|---|---|
| React Dashboard | http://localhost:5173 |
| FastAPI | http://localhost:8000 |
| API Documentation | http://localhost:8000/docs |
| Airflow | http://localhost:8080 |

---

## 🐳 Docker Commands

```bash
# Start services
docker compose up -d

# Check containers
docker compose ps

# View logs
docker compose logs -f

# Restart services
docker compose restart

# Stop services
docker compose down
```

---

## 📂 Project Structure

```text
Smart-City-Data-Engineering/
│
├── backend/
│   ├── main.py
│   └── email_service.py
│
├── frontend/
│   ├── src/
│   └── package.json
│
├── dags/
│   └── smartcity_pipeline_dag.py
│
├── requirements.txt
├── docker-compose.yml
├── .gitignore
└── README.md
```

*Additional folders and files are present in the repository.*

---

## 🔒 Security

- Environment variables are used for credentials.
- Authentication protects pipeline-triggering operations.
- Admin approval controls pipeline access.
- Sensitive configuration files must not be committed to GitHub.

---

## 👨‍💻 Author

**Bhingi Manoj**

🎓 Malla Reddy College of Engineering and Technology

- GitHub: https://github.com/Bmanoj93
- LinkedIn: https://www.linkedin.com/in/manoj-bhingi-285461368/

---

<p align="center">
  ⭐ If you find this project interesting, consider giving it a star!
</p>

<p align="center">
  **Built with ❤️ using modern Data Engineering technologies**
</p>
