-- Catalogue-only. Confirmed current IDs from the public product API. No deletes.
-- Running Warehouse men's US 9 measurements:
-- https://www.runningwarehouse.com/ASICS_Novablast_5/descpage-A5NM01.html
-- https://www.runningwarehouse.com/ASICS_Novablast_6/descpage-ANB6M1.html
CREATE TABLE _novablast_matchup_guard (ok INTEGER NOT NULL CHECK (ok = 1));
INSERT INTO _novablast_matchup_guard SELECT CASE WHEN
  EXISTS (SELECT 1 FROM running_shoes WHERE id = 186 AND slug = 'asics-novablast-5' AND brand = 'ASICS' AND model = 'Novablast 5' AND series_name = 'Novablast')
  AND EXISTS (SELECT 1 FROM running_shoes WHERE id = 781 AND slug = 'asics-novablast-6' AND brand = 'ASICS' AND model = 'NOVABLAST 6' AND series_name = 'Novablast')
  AND NOT EXISTS (SELECT 1 FROM shoe_comparisons WHERE slug = 'asics-novablast-6-vs-asics-novablast-5' AND (shoe1_id != 781 OR shoe2_id != 186))
  AND NOT EXISTS (SELECT 1 FROM shoe_comparisons WHERE slug != 'asics-novablast-6-vs-asics-novablast-5' AND ((shoe1_id = 186 AND shoe2_id = 781) OR (shoe1_id = 781 AND shoe2_id = 186)))
  THEN 1 ELSE 0 END;

UPDATE running_shoes
SET weight = 8.7, heel_stack_height = 41, forefoot_stack_height = 33, heel_to_toe_drop = 8,
    source_url = 'https://www.runningwarehouse.com/ASICS_Novablast_5/descpage-A5NM01.html',
    data_source = 'running_warehouse', last_verified = '2026-11-29T00:00:00.000Z',
    description = 'Neutral road trainer for daily mileage with FF BLAST MAX foam. Running Warehouse lists 8.7 oz in men''s US 9, a 41/33 mm stack, and an 8 mm offset. This is a checked specification, not a stock check or wear test.'
WHERE id = 186 AND slug = 'asics-novablast-5'
  AND (last_verified IS NULL OR date(last_verified) < '2026-11-29');

INSERT INTO shoe_comparisons (slug, shoe1_id, shoe2_id, comparison_type, title, meta_description, view_count)
SELECT 'asics-novablast-6-vs-asics-novablast-5', 781, 186, 'evolution', 'ASICS Novablast 5 vs 6',
  'Compare ASICS Novablast 5 and 6: documented updates, weight, stack and drop for these everyday road trainers.', 0
WHERE NOT EXISTS (SELECT 1 FROM shoe_comparisons WHERE slug = 'asics-novablast-6-vs-asics-novablast-5');

DROP TABLE _novablast_matchup_guard;
