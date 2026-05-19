from app.models.saved_feed import SavedFeed


class SavedFeedException(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class SavedFeedService:
    def list_public_feeds(self):
        return list(SavedFeed.objects.order_by("-created_at"))

    def get_by_slug(self, slug: str):
        if not slug:
            return None
        return SavedFeed.objects.filter(slug=slug).first()

    def upsert_feed(
        self,
        *,
        slug: str,
        name: str,
        feed_id_hex: str,
        ttl_seconds: int,
        value_type: int,
        decimals: int,
        display_unit: str,
        source: str | None,
        program: str | None,
        owner_pubkey: str | None = None,
        yes_token: str | None = None,
        no_token: str | None = None,
        created_by=None,
    ):
        if not slug:
            raise SavedFeedException("missing slug")
        if not feed_id_hex:
            raise SavedFeedException("missing feed id")

        slug = slug.strip()
        name = name.strip() if isinstance(name, str) else ""
        feed_id_hex = feed_id_hex.strip().lower()
        display_unit = display_unit.strip() if isinstance(display_unit, str) else ""

        try:
            feed_id = bytes.fromhex(feed_id_hex)
        except ValueError as exc:
            raise SavedFeedException("invalid feed id") from exc
        if len(feed_id) != 32:
            raise SavedFeedException("invalid feed id")

        existing = SavedFeed.objects.filter(feed_id_hex=feed_id_hex).first()
        if existing:
            if slug:
                existing.slug = slug
            if name:
                existing.name = name
            existing.ttl_seconds = int(ttl_seconds)
            existing.value_type = int(value_type)
            existing.decimals = int(decimals)
            existing.display_unit = display_unit
            existing.source = source
            existing.program = program or "feed-mvp"
            if owner_pubkey and not existing.owner_pubkey:
                existing.owner_pubkey = owner_pubkey
            if yes_token and not existing.yes_token:
                existing.yes_token = yes_token
            if no_token and not existing.no_token:
                existing.no_token = no_token
            if created_by is not None and existing.created_by_id is None:
                existing.created_by = created_by
            existing.save()
            return existing

        return SavedFeed.objects.create(
            slug=slug,
            name=name or slug,
            feed_id_hex=feed_id_hex,
            ttl_seconds=int(ttl_seconds),
            value_type=int(value_type),
            decimals=int(decimals),
            display_unit=display_unit,
            source=source,
            program=program or "feed-mvp",
            owner_pubkey=owner_pubkey,
            yes_token=yes_token,
            no_token=no_token,
            created_by=created_by,
        )


saved_feed_service = SavedFeedService()
