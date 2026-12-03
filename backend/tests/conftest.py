import os
import tempfile

# TEST_DATABASE_URL lets the same tests run on PostgreSQL.
os.environ["DATABASE_URL"] = os.getenv("TEST_DATABASE_URL") or (
    f"sqlite:///{tempfile.mkdtemp()}/t.db".replace("\\", "/"))
os.environ["GEMINI_API_KEY"] = ""
os.environ["GOOGLE_CLIENT_ID"] = os.environ["ADMIN_EMAILS"] = ""
os.environ["AUTH_DISABLED"] = "1"
os.environ["ADMIN_PASSWORD"] = "test-only-" + os.urandom(8).hex()

from backend.app import auth  # noqa: E402

auth.AUTO_ADMIN = True  # only where a test leaves AUTH_DISABLED on
