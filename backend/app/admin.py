"""Moderation from the command line: python -m app.admin reported|show|hide <player id>"""

import asyncio
import sys
import uuid

from sqlalchemy import delete, func, select

from .db import Session
from .models import Player, Report
from .ranking import set_hidden


async def main(action: str, player_id: str | None = None) -> None:
    async with Session() as db, db.begin():
        if action == "reported":
            count = func.count()
            rows = await db.execute(
                select(Player, count)
                .join(Report, Report.player_id == Player.id)
                .group_by(Player.id)
                .order_by(count.desc())
                .limit(50)
            )
            for player, reports in rows:
                state = "hidden" if player.hidden else "shown"
                print(player.id, state, f"{reports} reports", player.nickname, sep="\t")
            return
        player = await db.get_one(Player, uuid.UUID(player_id))
        await set_hidden(db, player, action == "hide")
        if action == "show":
            # Cleared by a person, so old reports don't hide them again.
            await db.execute(delete(Report).where(Report.player_id == player.id))
        print(player.nickname, "is now", "hidden" if player.hidden else "shown")


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("reported", "hide", "show"):
        sys.exit(__doc__)
    asyncio.run(main(*sys.argv[1:3]))
