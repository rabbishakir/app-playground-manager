import os

import boto3
from botocore.exceptions import ClientError
from fastapi import APIRouter, HTTPException

router = APIRouter(tags=["storage"])
BUCKET = os.environ["S3_BUCKET"]
s3 = boto3.client(
    "s3", endpoint_url=os.environ["S3_ENDPOINT"], region_name=os.environ["S3_REGION"],
    aws_access_key_id=os.environ["S3_ACCESS_KEY"], aws_secret_access_key=os.environ["S3_SECRET_KEY"],
)


def ensure_bucket():
    try:
        s3.head_bucket(Bucket=BUCKET)
    except ClientError:
        s3.create_bucket(Bucket=BUCKET)


@router.get("/api/storage")
def list_objects():
    try:
        ensure_bucket()
        r = s3.list_objects_v2(Bucket=BUCKET)
        return {"bucket": BUCKET, "objects": [o["Key"] for o in r.get("Contents", [])]}
    except Exception as e:  # noqa: BLE001
        raise HTTPException(500, str(e))
