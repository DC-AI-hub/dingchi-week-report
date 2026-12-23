"""周报 Excel 导出视图：返回文件流，不使用 JSON 统一包络。"""

from urllib.parse import quote

from django.http import HttpResponse
from django.views.decorators.http import require_GET

from apps.accounts.public import AuthenticationError, require_user
from apps.core.http import api_error, log_unhandled_exception

from .services import submission_export as export

XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@require_GET
def weekly_export_view(request):
    """GET /api/v1/report-submissions/weekly/export/

    认证：Bearer；权限：与周报列表一致（本人/下属/共享，均可导出）。
    参数：沿用列表筛选（month_key、period_start、period_end、employee_id、
    group_id、employee_name、status、role_code），view 支持 mine/members/shared/all，
    默认 all（所有可见周报）。
    成功：xlsx 文件流；失败：401/403/400 JSON 错误。
    """
    try:
        user, role = require_user(request)
        filename, content, total, detail_count = export.export_weekly(user, role, request.GET)
    except AuthenticationError as exc:
        return api_error(exc.code, str(exc), status=401)
    except PermissionError as exc:
        return api_error("FORBIDDEN", str(exc), status=403)
    except (ValueError, TypeError) as exc:
        return api_error("INVALID_REQUEST", str(exc), status=400)
    except Exception as exc:
        log_unhandled_exception(exc, context="weekly_export")
        return api_error("INTERNAL_ERROR", "导出失败，请稍后重试或缩小筛选范围。", status=500)

    response = HttpResponse(content, content_type=XLSX_CONTENT_TYPE)
    response["Content-Disposition"] = f"attachment; filename*=UTF-8''{quote(filename)}"
    response["X-Export-Submissions"] = str(total)
    response["X-Export-Items"] = str(detail_count)
    return response
