
from datetime import datetime, timedelta
import os
import time
import requests

from airflow import DAG
from airflow.operators.python import PythonOperator


# =========================================================
# DATABRICKS CONFIGURATION
# =========================================================

DATABRICKS_HOST = os.environ["DATABRICKS_HOST"].rstrip("/")
DATABRICKS_TOKEN = os.environ["DATABRICKS_JOBS_TOKEN"]

JOB_ID = 282951840913042

HEADERS = {
    "Authorization": f"Bearer {DATABRICKS_TOKEN}",
    "Content-Type": "application/json"
}


# =========================================================
# TRIGGER AND MONITOR DATABRICKS JOB
# =========================================================

def trigger_and_monitor_databricks_job():

    # Step 1: Trigger Databricks job ONLY ONCE
    trigger_url = f"{DATABRICKS_HOST}/api/2.1/jobs/run-now"

    print("Triggering Databricks job...")

    response = requests.post(
        trigger_url,
        headers=HEADERS,
        json={"job_id": JOB_ID},
        timeout=(15, 30)
    )

    if response.status_code != 200:
        print("Databricks API Status:", response.status_code)
        print("Databricks API Error:", response.text)
        raise Exception("Failed to trigger Databricks job")

    run_id = response.json()["run_id"]

    print("Databricks job triggered successfully!")
    print("Job ID:", JOB_ID)
    print("Run ID:", run_id)

    # Step 2: Monitor the existing run
    status_url = f"{DATABRICKS_HOST}/api/2.1/jobs/runs/get"

    consecutive_errors = 0
    max_errors = 5

    while True:

        try:

            status_response = requests.get(
                status_url,
                headers=HEADERS,
                params={"run_id": run_id},
                timeout=(15, 30)
            )

            status_response.raise_for_status()

            run_data = status_response.json()

            # Reset error counter after successful request
            consecutive_errors = 0

        except requests.exceptions.RequestException as error:

            consecutive_errors += 1

            print(
                f"Temporary monitoring error "
                f"({consecutive_errors}/{max_errors}): {error}"
            )

            if consecutive_errors >= max_errors:

                raise Exception(
                    "Unable to monitor Databricks job after "
                    f"{max_errors} consecutive attempts."
                ) from error

            wait_time = min(10 * consecutive_errors, 60)

            print(
                f"Retrying status check in {wait_time} seconds..."
            )

            time.sleep(wait_time)
            continue

        # Step 3: Extract current status
        state = run_data.get("state", {})

        life_cycle = state.get("life_cycle_state")
        result = state.get("result_state")

        print("Current Databricks status:", life_cycle)

        # Step 4: Check successful completion
        if life_cycle == "TERMINATED":

            if result == "SUCCESS":

                print(
                    "Databricks pipeline completed successfully!"
                )

                print("Final Run ID:", run_id)

                return

            raise Exception(
                f"Databricks pipeline failed. Result: {result}"
            )

        # Step 5: Check unsuccessful termination states
        if life_cycle in ["INTERNAL_ERROR", "SKIPPED"]:

            raise Exception(
                f"Databricks job stopped. State: {life_cycle}"
            )

        # Step 6: Continue monitoring
        time.sleep(30)


# =========================================================
# AIRFLOW DAG CONFIGURATION
# =========================================================

default_args = {
    "owner": "smart_city",
    "depends_on_past": False,
    "retries": 0
}


with DAG(
    dag_id="smartcity_pipeline",
    default_args=default_args,
    description="Smart City Databricks Data Engineering Pipeline",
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
