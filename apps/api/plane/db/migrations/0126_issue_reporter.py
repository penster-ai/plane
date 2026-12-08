import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models
from django.db.models import F


def backfill_reporter_from_creator(apps, schema_editor):
    """Seed the reporter of existing work items with their creator, so old items match the Jira-style
    default new items get. Only rows without a reporter are touched."""
    Issue = apps.get_model("db", "Issue")
    Issue.objects.filter(reporter__isnull=True).update(reporter=F("created_by"))


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0125_reset_project_deploy_board_identity"),
    ]

    operations = [
        migrations.AddField(
            model_name="issue",
            name="reporter",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="issue_reporter",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.RunPython(backfill_reporter_from_creator, migrations.RunPython.noop),
    ]
