"""The two Groq keys, shared by the Health buddy agent and the soil test's voice input.

GROQ_API_KEY and GROQ_API_KEY_BACKUP are set only in the environment (Render, or
backend/.env locally), never in code. Each feature has its own main key and uses
the other one as its backup, so heavy use of one feature cannot use up the
other's quota, and either key can expire without stopping both features:

    Health buddy agent: GROQ_API_KEY first, then GROQ_API_KEY_BACKUP
    Voice input:        GROQ_API_KEY_BACKUP first, then GROQ_API_KEY

With only one key set, both features use it.
"""

import os

import groq

# Errors that mean "this key cannot be used right now": wrong, expired or revoked,
# not allowed, or its quota is used up. Anything else is not the key's fault.
KEY_REFUSED = (groq.AuthenticationError, groq.PermissionDeniedError, groq.RateLimitError)


def groq_keys(*, backup_first: bool = False) -> list[str]:
    """The keys that are set, in the order to try them, without repeats."""
    names = ("GROQ_API_KEY_BACKUP", "GROQ_API_KEY") if backup_first else ("GROQ_API_KEY", "GROQ_API_KEY_BACKUP")
    keys = []
    for name in names:
        key = (os.environ.get(name) or "").strip()
        if key and key not in keys:
            keys.append(key)
    return keys
