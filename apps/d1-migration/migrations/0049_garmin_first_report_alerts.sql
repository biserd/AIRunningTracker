-- User-requested, one-time alert. No email, activity or health content in the queue.
CREATE TABLE IF NOT EXISTS garmin_first_report_alerts (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  requested_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','claimed','sent','blocked','failed'))
);
CREATE INDEX IF NOT EXISTS garmin_first_report_due ON garmin_first_report_alerts(state, expires_at);

CREATE TRIGGER IF NOT EXISTS garmin_alert_connection_update AFTER UPDATE ON garmin_connections
WHEN NEW.status != 'connected' OR NEW.garmin_user_id != OLD.garmin_user_id
BEGIN
  DELETE FROM garmin_first_report_alerts WHERE user_id=OLD.user_id;
END;

CREATE TRIGGER IF NOT EXISTS garmin_alert_connection_removed AFTER DELETE ON garmin_connections
BEGIN
  DELETE FROM garmin_first_report_alerts WHERE user_id=OLD.user_id;
END;

CREATE TRIGGER IF NOT EXISTS garmin_alert_account_update
AFTER UPDATE OF email, marketing_opt_out, marketing_consent_status, marketing_unsubscribed_at, marketing_suppression_reason ON users
WHEN NEW.email IS NOT OLD.email OR NEW.marketing_opt_out IS NOT 0
  OR NEW.marketing_consent_status IS NOT 'consented' OR NEW.marketing_unsubscribed_at IS NOT NULL
  OR NEW.marketing_suppression_reason IS NOT NULL
BEGIN
  DELETE FROM garmin_first_report_alerts WHERE user_id=OLD.id;
END;
