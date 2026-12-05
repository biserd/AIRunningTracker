-- Add only the exact 41 vs 39 pairing. Do not rename or redirect 39 vs 40.
-- Both model rows must already exist. A reversed or otherwise named equivalent is preserved.
INSERT INTO shoe_comparisons (
  slug, shoe1_id, shoe2_id, comparison_type, title, meta_description,
  verdict, verdict_winner, verdict_reason, key_differences
)
SELECT 'nike-pegasus-41-vs-nike-pegasus-39', current.id, previous.id, 'evolution',
  'Nike Pegasus 39 vs 41: ReactX, Fit & Upgrade Guide',
  'Compare Pegasus 39 and Pegasus 41 for everyday road running, including ReactX cushioning, fit and the upgrade decision.',
  'Keep a well-fitting Pegasus 39 for daily running; try Pegasus 41 if replacing a worn pair or curious about the ReactX update.',
  NULL, 'Source-checked catalogue editorial; not a wear test.',
  json_array('Nike identifies ReactX and Air Zoom in Pegasus 41. Stored measurements are not assumed comparable.')
FROM running_shoes AS current
CROSS JOIN running_shoes AS previous
WHERE current.slug='nike-pegasus-41' AND previous.slug='nike-pegasus-39'
AND NOT EXISTS (
  SELECT 1 FROM shoe_comparisons
  WHERE (shoe1_id=current.id AND shoe2_id=previous.id)
     OR (shoe1_id=previous.id AND shoe2_id=current.id)
)
ON CONFLICT(slug) DO NOTHING;
