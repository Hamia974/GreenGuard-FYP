import logging

from django.db import transaction

logger = logging.getLogger("greenguard")


def delete_stored_file(field_file, using="default"):
    """Remove a FileField's file from storage once the row's deletion commits.

    Django deletes rows but never the files they point to, so leaf photos and
    profile pictures would stay in the Supabase Storage bucket after a test or
    an account is deleted. Waiting for the commit keeps the file if the
    deletion is rolled back.
    """
    name = getattr(field_file, "name", "")
    if not name:
        return
    storage = field_file.storage

    def _delete():
        try:
            storage.delete(name)
        except Exception as exc:  # storage outage must not break the request
            logger.warning(
                "Could not delete stored file %s (%s).", name, type(exc).__name__
            )

    transaction.on_commit(_delete, using=using)


def delete_files_of(field_name):
    """Build a post_delete receiver that removes the given file field's file."""

    def receiver(sender, instance, using="default", **kwargs):
        delete_stored_file(getattr(instance, field_name, None), using=using)

    return receiver
