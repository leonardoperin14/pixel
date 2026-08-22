-- Purchase intents no longer occupy the mural before payment. Release any
-- temporary locks created by the previous reservation-first flow. Paid and
-- published advertisement cells are preserved because their rows use
-- advertisement_id rather than reservation_id.
DELETE FROM mural_cells WHERE reservation_id IS NOT NULL;
