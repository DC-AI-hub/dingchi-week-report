from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from apps.core.http import parse_json_object

from .services import reader_state
from .submission_views import invoke


@csrf_exempt
@require_http_methods(["GET", "POST"])
def state(request, month_key):
    """GET/POST /api/v1/reader-state/{YYYY-MM}/，仅当前 Bearer 账号，统一 X-Trace-ID。

    GET 无参数。POST JSON 可选 settings(列数组 columns、pinned、density)、
    preferences(可选字号size为14/16/18，focus隐藏组织、tracking任务追踪、expanded展开正文均为布尔)，
    reads(员工字符串ID到 ISO 更新时间 version 和布尔 read，最多500条)、
    import_only(布尔，默认false，旧记录仅补缺)。列宽100~600像素。
    幂等返回 {settings:null或配置,preferences:已保存偏好(可选),reads:当前月可见版本映射}，只增字段。
    400 INVALID_REQUEST、401 未认证、403 FORBIDDEN、404 版本失效。
    """
    return invoke(
        request,
        lambda user, role: reader_state.sync(
            user,
            role,
            month_key,
            parse_json_object(request) if request.method == "POST" else None,
        ),
    )
