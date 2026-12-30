"""Password rules of our own, run by Django's validate_password with its built-in ones
(AUTH_PASSWORD_VALIDATORS in config/settings.py)."""

from django.core.exceptions import ValidationError


class NoWhitespacePasswordValidator:
    """A password may not contain spaces, tabs or line breaks anywhere.

    A space typed by accident (often at the start or end, or added by a phone's
    keyboard) is invisible in a password box, so the farmer could not sign in again.
    """

    message = "Password must not contain spaces."
    code = "password_has_whitespace"

    def validate(self, password, user=None):
        if any(character.isspace() for character in password):
            raise ValidationError(self.message, code=self.code)

    def get_help_text(self):
        return "Your password must not contain spaces."
