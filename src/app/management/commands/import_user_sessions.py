import csv
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from app.models.managed_upload_registry import ManagedUploadRegistry
from app.models.user import User
from app.services.managed_upload_registry_service import (
    ManagedUploadRegistryException,
    managed_upload_registry_service,
)
from core.logging import logger


def _parse_optional_int(value: str | None, field_name: str, row_number: int) -> int | None:
    if value is None:
        return None
    raw = str(value).strip()
    if raw == "":
        return None
    try:
        parsed = int(raw)
    except ValueError as exc:
        raise CommandError(f"Row {row_number} invalid {field_name}: {raw}") from exc
    if parsed < 0:
        raise CommandError(f"Row {row_number} {field_name} must be non-negative")
    return parsed


class Command(BaseCommand):
    help = "Import managed upload registry entries from a CSV mapping email to session PDA."

    def add_arguments(self, parser):
        parser.add_argument(
            "--csv",
            dest="csv_path",
            required=True,
            help="Path to CSV containing email and session_pda columns.",
        )

    def handle(self, *args, **options):
        csv_path = Path(options["csv_path"]).expanduser()
        if not csv_path.exists():
            raise CommandError(f"CSV file not found: {csv_path}")

        rows: list[tuple[int, str, str, int | None, int | None, str, str | None]] = []

        with csv_path.open("r", encoding="utf-8", newline="") as csv_file:
            reader = csv.DictReader(csv_file)
            fieldnames = reader.fieldnames or []
            if "email" not in fieldnames:
                raise CommandError("CSV missing required column: email")

            session_field = None
            if "session_pda" in fieldnames:
                session_field = "session_pda"
            elif "session_pubkey" in fieldnames:
                session_field = "session_pubkey"
            if session_field is None:
                raise CommandError("CSV missing required column: session_pda")

            for row_number, row in enumerate(reader, start=2):
                email = (row.get("email") or "").strip().lower()
                session_pubkey = (row.get(session_field) or "").strip()
                if not email:
                    raise CommandError(f"Row {row_number} missing email")
                if not session_pubkey:
                    raise CommandError(f"Row {row_number} missing session_pda")

                size_bytes = _parse_optional_int(
                    row.get("size_bytes") or row.get("sizeBytes"),
                    "size_bytes",
                    row_number,
                )
                chunk_count = _parse_optional_int(
                    row.get("chunk_count") or row.get("chunkCount"),
                    "chunk_count",
                    row_number,
                )
                upload_method_raw = (
                    row.get("upload_method") or row.get("uploadMethod") or ""
                ).strip()
                upload_method = upload_method_raw or "managed"

                rows.append(
                    (
                        row_number,
                        email,
                        session_pubkey,
                        size_bytes,
                        chunk_count,
                        upload_method,
                        upload_method_raw,
                    )
                )

        if not rows:
            raise CommandError("CSV contains no rows")

        created = 0
        updated = 0

        with transaction.atomic():
            for (
                row_number,
                email,
                session_pubkey,
                size_bytes,
                chunk_count,
                upload_method,
                upload_method_raw,
            ) in rows:
                user = User.objects.filter(email=email).first()
                if user is None:
                    raise CommandError(f"Row {row_number} user not found for {email}")

                existing = ManagedUploadRegistry.objects.filter(
                    session_pubkey=session_pubkey
                ).first()

                if existing:
                    if existing.user_id != user.id:
                        raise CommandError(
                            f"Row {row_number} session already registered to another user"
                        )
                    if size_bytes is None:
                        size_bytes = existing.size_bytes
                    if chunk_count is None:
                        chunk_count = existing.chunk_count
                    if not upload_method_raw:
                        upload_method = existing.upload_method or "managed"
                    updated += 1
                else:
                    created += 1

                try:
                    managed_upload_registry_service.record_completed_upload(
                        user=user,
                        session_pubkey=session_pubkey,
                        size_bytes=size_bytes,
                        chunk_count=chunk_count,
                        upload_method=upload_method,
                    )
                except ManagedUploadRegistryException as exc:
                    raise CommandError(
                        f"Row {row_number} registry error for {email}: {exc.message}"
                    ) from exc

        logger.info(
            "Managed upload registry import complete: %s created, %s updated",
            created,
            updated,
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"Imported {len(rows)} records (created {created}, updated {updated})."
            )
        )
