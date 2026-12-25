import secrets

# No 0/O or 1/I/L, so a code can be read out loud.
LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def new_code(length: int = 8) -> str:
    return "".join(secrets.choice(LETTERS) for _ in range(length))
