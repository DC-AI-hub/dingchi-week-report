from django.db import transaction

from .. import reader_dao as dao
from .monthly_overview import visible_rows
from .monthly_plan_tasks import validate_month_key

_fields = set(
    [
        "customer",
        "name",
        "output",
        "progress",
        "percent",
        "reason",
        "content",
        "date",
        "actual",
        "quality",
        "rate",
        "next",
        "owner",
        "partners",
        "links",
    ]
)


def _settings(value):
    if not isinstance(value, dict) or set(value) != {"columns", "density", "pinned"}:
        raise ValueError("列配置格式错误")
    columns = value["columns"]
    if not isinstance(columns, list) or len(columns) != len(_fields):
        raise ValueError("列配置不完整")
    visible, keys = set(), set()
    for col in columns:
        if not isinstance(col, dict) or set(col) != {"key", "width", "show"}:
            raise ValueError("列字段错误")
        key = col["key"]
        if (
            not isinstance(key, str)
            or key not in _fields
            or key in keys
            or not isinstance(col["show"], bool)
        ):
            raise ValueError("列名或显示状态错误")
        if type(col["width"]) is not int or not 100 <= col["width"] <= 600:
            raise ValueError("列宽超出范围")
        keys.add(key)
        if col["show"]:
            visible.add(key)
    if not visible or not isinstance(value["pinned"], str) or value["pinned"] not in visible | {""}:
        raise ValueError("至少保留一列，冻结列必须可见")
    if value["density"] not in ("紧凑", "标准", "宽松"):
        raise ValueError("显示模式错误")
    return value


def _changes(payload, versions):
    reads = payload.get("reads", {})
    if not isinstance(reads, dict) or len(reads) > 500:
        raise ValueError("阅读记录格式错误")
    for employee, item in reads.items():
        if employee not in versions:
            raise PermissionError("该月报不可访问")
        if not isinstance(item, dict) or set(item) != {"version", "read"}:
            raise ValueError("阅读状态格式错误")
        if not isinstance(item["read"], bool):
            raise ValueError("阅读状态须为布尔值")
        if item["version"] != versions[employee]:
            raise LookupError("月报已更新，请刷新后重试")
    return reads


@transaction.atomic
def _write(reader, month, payload, versions):
    if set(payload) - {"settings", "reads", "import_only", "preferences"}:
        raise ValueError("不支持的参数")
    importing = payload.get("import_only", False)
    if not isinstance(importing, bool):
        raise ValueError("导入标志错误")
    changes = _changes(payload, versions)
    if "settings" in payload:
        value = _settings(payload["settings"])
        config = dao.locked(reader, "")
        if not importing or not config.state:
            dao.save(config, value)
    if "preferences" in payload:
        prefs = payload["preferences"]
        if not isinstance(prefs, dict) or set(prefs) - {"size", "focus", "tracking", "expanded"}:
            raise ValueError("阅读偏好格式错误")
        for key, value in prefs.items():
            if key == "size":
                if type(value) is not int or value not in (14, 16, 18):
                    raise ValueError("字号无效")
            elif not isinstance(value, bool):
                raise ValueError("阅读开关须为布尔值")
        if prefs:
            view = dao.locked(reader, "view")
            dao.save(view, prefs | view.state if importing else view.state | prefs)
    if changes:
        row = dao.locked(reader, month)
        # 显式未读也要保留，避免另一台设备导入旧已读标记将其覆盖。
        updated = dict(row.state)
        for employee, item in changes.items():
            if not importing or updated.get(employee, {}).get("version") != item["version"]:
                updated[employee] = item
        dao.save(row, updated)


def sync(user, role, month, payload=None):
    month = validate_month_key(month)
    rows = visible_rows(user, role, {"view": "members", "month_key": month})
    versions = dao.versions(rows)
    if payload is not None:
        _write(user.id, month, payload, versions)
    states = dao.states(user.id, month)
    reads = {
        employee: item
        for employee, item in states.get(month, {}).items()
        if versions.get(employee) == item["version"]
    }
    result = {"settings": states.get(""), "reads": reads}
    if "view" in states:
        result["preferences"] = states["view"]
    return result
