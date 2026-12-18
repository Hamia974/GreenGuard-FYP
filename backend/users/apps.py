from django.apps import AppConfig
from django.db.models.signals import post_delete, post_migrate


def enable_row_level_security(using="default", **kwargs):
    """Turn on Row-Level Security for every table in the public schema.

    Supabase serves the public schema through its Data API, and flags any
    table without RLS as publicly readable and writable. Django connects as
    the tables' owner, which bypasses RLS, so the app is unaffected; only the
    Data API roles (anon, authenticated) are shut out. Runs after migrate so
    that tables added by new migrations are covered too.
    """
    from django.db import connections

    connection = connections[using]
    if connection.vendor != "postgresql":
        return
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT c.relname
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relkind IN ('r', 'p')
              AND NOT c.relrowsecurity
              AND pg_get_userbyid(c.relowner) = current_user
            """
        )
        for (table,) in cursor.fetchall():
            cursor.execute(
                f"ALTER TABLE public.{connection.ops.quote_name(table)} "
                "ENABLE ROW LEVEL SECURITY"
            )


class UsersConfig(AppConfig):
    name = 'users'

    def ready(self):
        # Django sends post_migrate once per app; the check is cheap and
        # only alters tables that still lack RLS, so repeats are harmless.
        post_migrate.connect(
            enable_row_level_security,
            dispatch_uid="greenguard_enable_row_level_security",
        )

        from .stored_files import delete_files_of

        post_delete.connect(
            delete_files_of("profile_image"),
            sender="users.User",
            weak=False,
            dispatch_uid="greenguard_delete_profile_image",
        )
