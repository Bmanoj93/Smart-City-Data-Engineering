
from datetime import datetime, timedelta
import os
import time
import requests

from airflow import DAG
from airflow.operators.python import PythonOperator


DATABRICKS_HOST = os.environ["DATABRICKS_HOST"]
DATABRICKS_TOKEN = os.environ["DATABRICKS_JOBS_TOKEN"]

JOB_ID = 282951840913042

HEADERS = {
    "Authorization": f"Bearer {DATABRICKS_TOKEN}",
    "Content-Type": "application/json"
}


def trigger_and_monitor_databricks_job():

    # Step 1: Trigger Databricks job
    trigger_url = f"{DATABRICKS_HOST}/api/2.1/jobs/run-now"

    response = requests.post(
        trigger_url,
        headers=HEADERS,
        json={"job_id": JOB_ID},
        timeout=30
    )

    if response.status_code != 200:
        print("Databricks API Status:", response.status_code)
        print("Databricks API Error:", response.text)
        raise Exception("Failed to trigger Databricks job")

    run_id = response.json()["run_id"]

    print("Databricks job triggered!")
    print("Run ID:", run_id)

    # Step 2: Monitor job status
    status_url = f"{DATABRICKS_HOST}/api/2.1/jobs/runs/get"

    while True:

        status_response = requests.get(
            status_url,
            headers=HEADERS,
            params={"run_id": run_id},
            timeout=30
        )

        status_response.raise_for_status()

        run_data = status_response.json()

        life_cycle = run_data["state"]["life_cycle_state"]
        result = run_data["state"].get("result_state")

        print("Current Databricks status:", life_cycle)

        # Step 3: Check completion
        if life_cycle == "TERMINATED":

            if result == "SUCCESS":
                print("Databricks pipeline completed successfully!")
                return

            raise Exception(
                f"Databricks pipeline failed. Result: {result}"
            )

        if life_cycle in ["INTERNAL_ERROR", "SKIPPED"]:
            raise Exception(
                f"Databricks job stopped. State: {life_cycle}"
            )

        time.sleep(30)


with DAG(
    dag_id="smartcity_pipeline",
    start_date=datetime(2026, 12, 25),
    schedule=None,
    catchup=False,
    tags=["smart-city", "databricks"]
) as dag:

    trigger_job = PythonOperator(
        task_id="trigger_and_monitor_databricks_job",
        python_callable=trigger_and_monitor_databricks_job,
        execution_timeout=timedelta(hours=2)
    )
