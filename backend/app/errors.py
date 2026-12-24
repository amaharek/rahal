from fastapi import HTTPException


def problem(status: int, code: str) -> HTTPException:
    """An error with a code the website can translate."""
    return HTTPException(status, detail={"code": code})
