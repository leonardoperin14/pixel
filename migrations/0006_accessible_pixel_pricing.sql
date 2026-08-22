-- Start at R$ 0.10 per real pixel and increase with mural scarcity.
-- The final 10% remains premium at R$ 1.00 per pixel.
UPDATE pricing_tiers
SET price_per_pixel_cents = CASE id
  WHEN 'tier-0' THEN 10
  WHEN 'tier-10' THEN 15
  WHEN 'tier-25' THEN 20
  WHEN 'tier-50' THEN 30
  WHEN 'tier-75' THEN 50
  WHEN 'tier-90' THEN 100
  ELSE price_per_pixel_cents
END;
