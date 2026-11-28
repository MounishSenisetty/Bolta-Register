class ApiError(Exception):
    """Explicit, user-presentable API error. Rendered as {"detail": {"code","message","extra"}}."""

    def __init__(self, status: int, code: str, message: str, extra: dict | None = None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.extra = extra or {}
