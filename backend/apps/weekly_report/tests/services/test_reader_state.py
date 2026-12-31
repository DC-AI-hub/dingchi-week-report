from datetime import date

import pytest

from apps.weekly_report.services import monthly_overview, reader_state
from apps.weekly_report.tests.services.test_monthly_plan_workflow import people as people
from apps.weekly_report.tests.services.test_submissions import legacy_week
from apps.weekly_report.tests.services.test_submissions import multi as multi

pytestmark = pytest.mark.django_db


def test_account_month_version_and_import(multi):
    owner, _, _, outsider = multi
    report = legacy_week(owner, "delivery", date(2026, 11, 30))
    month = "2026-11"
    key = str(owner.id)
    version = monthly_overview.list_months(owner, "delivery", {})["items"][0]["updated_at"]
    settings = {
        "columns": [{"key": k, "show": True, "width": 120} for k in sorted(reader_state._fields)],
        "pinned": "name",
        "density": "标准",
    }
    reads = {key: {"read": True, "version": version}}
    payload = {"settings": settings, "reads": reads}
    reader_state.sync(owner, "delivery", month, payload)
    assert reader_state.sync(owner, "delivery", month) == payload
    assert reader_state.sync(owner, "delivery", "2026-10") == {"settings": settings, "reads": {}}
    assert reader_state.sync(outsider, "delivery", month) == {"settings": None, "reads": {}}
    with pytest.raises(PermissionError):
        reader_state.sync(outsider, "delivery", month, payload)
    reader_state.sync(
        owner, "delivery", month, {"reads": {key: {"read": False, "version": version}}}
    )
    payload["import_only"] = True
    settings["density"] = "紧凑"
    result = reader_state.sync(owner, "delivery", month, payload)
    assert not result["reads"][key]["read"]
    assert result["settings"]["density"] == "标准"
    from apps.weekly_report.submission_models import ReportSubmission

    ReportSubmission.objects.get(pk=report.submission_id).save()
    assert reader_state.sync(owner, "delivery", month)["reads"] == {}
    with pytest.raises(LookupError):
        reader_state.sync(owner, "delivery", month, payload)


def test_cannot_override_owner_or_store_invalid_fields(multi):
    owner, _, _, outsider = multi
    for payload in [
        {"reader_id": str(outsider.id)},
        {"settings": {}},
        {"reads": []},
        {"reads": {"1": 1}},
    ]:
        with pytest.raises((ValueError, PermissionError)):
            reader_state.sync(owner, "delivery", "2026-12", payload)


def test_reading_preferences_follow_account(multi):
    owner, _, _, outsider = multi

    def sync(user, month, payload=None):
        return reader_state.sync(user, "delivery", month, payload)

    prefs = dict(size=18, focus=True, tracking=True, expanded=True)
    sync(owner, "2026-11", {"preferences": prefs})
    sync(owner, "2026-12", {"preferences": {"focus": False}})
    sync(owner, "2026-11", {"import_only": True, "preferences": {"size": 14}})
    assert sync(owner, "2026-12")["preferences"] == prefs | {"focus": False}
    assert "preferences" not in sync(outsider, "2026-12")
    for bad in [{"size": 17}, {"tracking": 1}, {"other": True}, None]:
        with pytest.raises(ValueError):
            sync(owner, "2026-11", {"preferences": bad})
