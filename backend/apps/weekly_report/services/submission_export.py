"""周报 Excel 导出：可见范围与列表页完全同源，读得到的周报即可导出。

导出以「周报正文」为主：每日工作总结、工作事项与进展直接展开在单元格中，
不再只导出周期、状态等元信息。

范围说明：
- mine    仅本人周报
- members 本人 + 可见下属（scope=all 时为全部在职人员）
- shared  他人直接共享给本人的周报
- all     上述全部取并集（默认），即"凡是有权限读到的周报"
"""

from __future__ import annotations

import io
from collections import defaultdict

from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from apps.accounts.public import (
    account_role_name,
    account_role_scope,
    shared_report_owner_ids,
    user_profiles,
    visible_user_ids,
)

from .. import dao as report_dao
from .. import submission_dao as dao
from ..models import WeeklyReportDailyTask
from . import submission_list as lists

MAX_EXPORT_SUBMISSIONS = 500

STATUS_LABELS = {
    "not_started": "未开始",
    "in_progress": "进行中",
    "completed": "已完成",
    "submitted": "已提交",
    "draft": "草稿",
    "pending": "待审批",
    "approved": "已通过",
    "rejected": "已驳回",
    "deleted": "已删除",
}

RISK_LABELS = {"low": "低", "medium": "中", "high": "高", "none": "无"}
ON_TIME_LABELS = {"on_time": "按期", "delayed": "延期", "early": "提前", "not_due": "未到期"}
WEEKDAYS = "一二三四五六日"

HEADER_FILL = PatternFill("solid", fgColor="477EE7")
HEADER_FONT = Font(name="微软雅黑", size=10, bold=True, color="FFFFFF")
BODY_FONT = Font(name="微软雅黑", size=10)
WRAP_TOP = Alignment(vertical="top", wrap_text=True)


def visible_owner_ids(user, role_code, view):
    """与列表页一致的可见人集合；view=all 时并入共享来源。"""
    if view not in {"mine", "members", "shared", "all"}:
        raise ValueError("导出范围无效。")
    if view == "mine":
        return [int(user.id)]
    if view == "shared":
        return [int(value) for value in shared_report_owner_ids(user.id)]
    if view == "members":
        if account_role_scope(role_code) == "self":
            return [int(user.id)]
        return [int(value) for value in visible_user_ids(user, role_code)]
    owners = {int(value) for value in visible_user_ids(user, role_code)}
    owners.add(int(user.id))
    owners.update(int(value) for value in shared_report_owner_ids(user.id))
    return sorted(owners)


def _text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "是" if value else "否"
    if isinstance(value, float) and value == int(value):
        return str(int(value))
    return str(value).strip()


def _percent(value) -> str:
    text = _text(value)
    if not text:
        return ""
    try:
        number = float(text)
    except ValueError:
        return text
    return f"{number:g}%"


def _period(parent) -> str:
    if parent.period_start and parent.period_end:
        return f"{parent.period_start:%Y-%m-%d} ~ {parent.period_end:%Y-%m-%d}"
    return parent.month_key or ""


def _daily_blocks(report_ids):
    """一次性取回所有日报，避免逐份查询。"""
    grouped = defaultdict(list)
    if not report_ids:
        return grouped
    rows = (
        WeeklyReportDailyTask.objects.filter(report_id__in=report_ids)
        .order_by("report_id", "work_date", "id")
        .values("report_id", "work_date", "work_content")
    )
    for row in rows:
        grouped[int(row["report_id"])].append(row)
    return grouped


def _daily_text(days) -> str:
    """每日总结合并为可读正文：【12-21 周一】内容。"""
    blocks = []
    for day in days:
        content = _text(day.get("work_content"))
        if not content:
            continue
        date = day.get("work_date")
        label = f"{date:%m-%d} 周{WEEKDAYS[date.weekday()]}" if date else "未标日期"
        blocks.append(f"【{label}】\n{content}")
    return "\n\n".join(blocks)


def _items_text(items) -> str:
    """工作事项合并为可读正文，含进展与完成率。"""
    blocks = []
    for index, item in enumerate(items, start=1):
        title = _text(item.get("task_name_snapshot")) or f"事项 {index}"
        lines = [f"{index}. {title}"]
        customer = _text(item.get("customer_name_snapshot"))
        if customer:
            lines.append(f"   客户：{customer}")
        for label, key in (("工作内容", "work_content"), ("产出", "output_description")):
            value = _text(item.get(key))
            if value:
                lines.append(f"   {label}：{value}")
        progress = _text(item.get("progress_text"))
        rate = _percent(item.get("completion_rate"))
        if progress or rate:
            suffix = f"（完成率 {rate}）" if rate else ""
            lines.append(f"   进展：{progress}{suffix}")
        planned = _text(item.get("planned_completion_date"))
        actual = _text(item.get("actual_completion_date"))
        if planned or actual:
            lines.append(f"   计划完成：{planned or '—'}　实际完成：{actual or '—'}")
        delay = _text(item.get("delay_reason"))
        if delay:
            lines.append(f"   延期原因：{delay}")
        next_action = _text(item.get("next_action"))
        if next_action:
            lines.append(f"   下一步：{next_action}")
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks)


def _risk_text(part) -> str:
    blocks = []
    level = RISK_LABELS.get(part.risk_level, _text(part.risk_level))
    if level:
        blocks.append(f"风险等级：{level}" + ("（已阻塞）" if part.risk_blocked else ""))
    for label, value in (
        ("风险说明", _text(part.risk_reason)),
        ("所需支持", _text(part.support_needed)),
        ("预计解决", _text(part.expected_resolve_date)),
    ):
        if value:
            blocks.append(f"{label}：{value}")
    return "\n".join(blocks)


def _sheet(workbook, title, headers, rows, widths):
    sheet = workbook.create_sheet(title)
    sheet.append(headers)
    for index in range(1, len(headers) + 1):
        cell = sheet.cell(row=1, column=index)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(vertical="center", horizontal="center", wrap_text=True)
    sheet.row_dimensions[1].height = 24
    for row in rows:
        sheet.append(row)
    for row in sheet.iter_rows(min_row=2):
        for cell in row:
            cell.font = BODY_FONT
            cell.alignment = WRAP_TOP
    for index, width in enumerate(widths, start=1):
        sheet.column_dimensions[get_column_letter(index)].width = width
    sheet.freeze_panes = "A2"
    if rows:
        sheet.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{len(rows) + 1}"
    return sheet


def export_weekly(user, role_code, filters):
    """返回 (文件名, xlsx 字节, 周报份数, 正文行数)。权限与列表一致。"""
    lists.validate_filters("weekly", filters)
    view = filters.get("view") or "all"
    owners = visible_owner_ids(user, role_code, view)
    if not owners:
        raise ValueError("当前没有可导出的周报。")

    queryset = dao.query("weekly", owners, filters).order_by("-period_start", "employee_id", "id")
    submissions = list(queryset[: MAX_EXPORT_SUBMISSIONS + 1])
    if len(submissions) > MAX_EXPORT_SUBMISSIONS:
        raise ValueError(
            f"符合条件的周报超过 {MAX_EXPORT_SUBMISSIONS} 份，请缩小月份、人员或时间范围后导出。"
        )
    if not submissions:
        raise ValueError("没有符合筛选条件的周报可导出。")

    profiles = user_profiles([row.employee_id for row in submissions])
    body_rows = []
    daily_rows = []
    detail_rows = []

    for parent in submissions:
        profile = profiles.get(parent.employee_id, {})
        employee_name = profile.get("employee_name", "")
        group_name = profile.get("group_name", "")
        parts = dao.part_rows(parent)
        daily_map = _daily_blocks([part.id for part in parts])
        submitted_at = (
            timezone.localtime(parent.submitted_at).strftime("%Y-%m-%d %H:%M")
            if parent.submitted_at
            else ""
        )

        for part in parts:
            role_name = account_role_name(part.role_code)
            items = report_dao.get_report_items(part.id)
            days = daily_map.get(int(part.id), [])
            base = [
                _period(parent),
                employee_name,
                group_name,
                role_name,
                STATUS_LABELS.get(part.status, part.status),
            ]
            body_rows.append(
                base
                + [
                    submitted_at,
                    _daily_text(days),
                    _items_text(items),
                    _text(part.summary),
                    _risk_text(part),
                    _text(part.next_action),
                ]
            )
            for day in days:
                date = day.get("work_date")
                daily_rows.append(
                    base[:4]
                    + [
                        f"{date:%Y-%m-%d}" if date else "",
                        f"周{WEEKDAYS[date.weekday()]}" if date else "",
                        _text(day.get("work_content")),
                    ]
                )
            for item in items:
                detail_rows.append(
                    base
                    + [
                        _text(item.get("customer_name_snapshot")),
                        _text(item.get("task_name_snapshot")),
                        _text(item.get("work_content")),
                        _text(item.get("output_description")),
                        _text(item.get("progress_text")),
                        _percent(item.get("completion_rate")),
                        _text(item.get("planned_completion_date")),
                        _text(item.get("actual_completion_date")),
                        ON_TIME_LABELS.get(
                            item.get("on_time_status"), _text(item.get("on_time_status"))
                        ),
                        _text(item.get("delay_reason")),
                        _text(item.get("next_action")),
                        _text(item.get("owner_name_snapshot")),
                        _text(item.get("collaborator_names")),
                    ]
                )

    workbook = Workbook()
    workbook.remove(workbook.active)
    _sheet(
        workbook,
        "周报正文",
        [
            "周报周期",
            "姓名",
            "部门/分组",
            "职位",
            "状态",
            "提交时间",
            "本周工作（每日总结）",
            "工作事项与进展",
            "周报小结",
            "风险与所需支持",
            "下一步安排",
        ],
        body_rows,
        [24, 11, 16, 16, 9, 16, 70, 70, 40, 32, 32],
    )
    _sheet(
        workbook,
        "每日工作",
        ["周报周期", "姓名", "部门/分组", "职位", "日期", "星期", "当日工作内容"],
        daily_rows,
        [24, 11, 16, 16, 13, 8, 100],
    )
    _sheet(
        workbook,
        "工作事项明细",
        [
            "周报周期",
            "姓名",
            "部门/分组",
            "职位",
            "状态",
            "客户",
            "工作事项",
            "工作内容",
            "产出说明",
            "进展情况",
            "完成率",
            "计划完成",
            "实际完成",
            "是否按期",
            "延期原因",
            "下一步安排",
            "负责人",
            "协作人",
        ],
        detail_rows,
        [24, 11, 16, 16, 9, 16, 24, 45, 30, 30, 10, 13, 13, 10, 24, 30, 12, 16],
    )
    workbook.properties.title = "周报导出"
    workbook.properties.creator = "鼎驰周报系统"

    buffer = io.BytesIO()
    workbook.save(buffer)
    stamp = timezone.localtime().strftime("%Y%m%d_%H%M%S")
    scope_label = {"mine": "我的", "members": "团队", "shared": "共享", "all": "全部可见"}[view]
    filename = f"周报导出_{scope_label}_{stamp}.xlsx"
    return filename, buffer.getvalue(), len(submissions), len(body_rows)
