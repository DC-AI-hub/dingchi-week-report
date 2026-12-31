from django.db.models import Max

from .models import ReaderState


def versions(rows):
    values = rows.order_by().values("employee_id").annotate(latest=Max("updated_at"))
    return {str(r["employee_id"]): r["latest"].isoformat() for r in values}


def states(reader_id, month):
    return dict(
        ReaderState.objects.filter(
            reader_id=reader_id, month_key__in=["", "view", month]
        ).values_list("month_key", "state")
    )


def locked(reader_id, month):
    return ReaderState.objects.select_for_update().get_or_create(
        reader_id=reader_id, month_key=month
    )[0]


def save(row, value):
    if row.state != value:
        row.state = value
        row.save(update_fields=["state", "updated_at"])
