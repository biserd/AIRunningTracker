import type { SqlDatabase } from '../d1/activities';
import type { RequestHandler, Express } from 'express';
import type { GarminStore } from './store';

export interface ReportMailer {
  isConfigured(): boolean;
  checkCloudflareSuppression(address:string): Promise<{status:string}>;
  sendEmail(message:{to:string;subject:string;html:string;text:string}, attempts:number): Promise<boolean>;
}

// Only verified email owners who explicitly requested this specific alert.
// The worker rechecks these conditions immediately before the atomic claim.
const owners = `FROM users u JOIN garmin_connections g ON g.user_id=u.id`;
const consent = `g.status='connected' AND EXISTS (SELECT 1 FROM json_each(g.permissions) WHERE value='ACTIVITY_EXPORT')
    AND u.email IS NOT NULL AND length(trim(u.email))>0
    AND u.marketing_consent_source='verified_account_email'
    AND u.marketing_consent_status='consented' AND u.marketing_opt_out=0
    AND u.marketing_unsubscribed_at IS NULL AND u.marketing_suppression_reason IS NULL`;
const recipient = `SELECT u.id,u.email ${owners} WHERE ${consent}`;
const qualifyingRun = (pending=false) => `EXISTS (SELECT 1 FROM garmin_activity_summaries s WHERE s.user_id=u.id ${pending?'AND s.received_at>=a.requested_at':''}
    AND julianday(s.start_date) BETWEEN julianday(?)-30 AND julianday(?)
    AND json_type(s.summary,'$.distance') IN ('real','integer') AND json_extract(s.summary,'$.distance')>=1000
    AND json_type(s.summary,'$.duration') IN ('real','integer') AND json_extract(s.summary,'$.duration')>0)`;

export function alertsEnabled() {
  return process.env.GARMIN_FIRST_REPORT_ALERTS_APPROVED === 'true' && process.env.GARMIN_SYNC_ENABLED === 'true';
}

export class FirstReportAlerts {
  constructor(private db:SqlDatabase, private mail:ReportMailer, private clock=()=>Date.now()) {}
  private now() { return new Date(this.clock()).toISOString(); }

  async status(id:number):Promise<'off'|'available'|'requested'> {
    if (!this.mail.isConfigured()) return 'off';
    const now=this.now();
    const row=await this.db.prepare(`SELECT (SELECT state FROM garmin_first_report_alerts WHERE user_id=r.id AND expires_at>?) AS state
      FROM (${recipient} AND u.id=? AND NOT ${qualifyingRun()}) r`).bind(now,id,now,now).first<{state:string|null}>();
    return !row ? 'off' : row.state==='pending' ? 'requested' : row.state ? 'off' : 'available';
  }

  static async cancel(db:SqlDatabase,id:number) {
      await db.prepare("DELETE FROM garmin_first_report_alerts WHERE user_id=? AND state='pending'").bind(id).run();
  }

  async request(id:number) {
    if(!this.mail.isConfigured()) throw Error('ALERT_UNAVAILABLE');
    const now=this.now(),expires=new Date(this.clock()+30*86400000).toISOString();
    const result=await this.db.prepare(`INSERT INTO garmin_first_report_alerts(user_id,requested_at,expires_at,state)
      SELECT id,?,?,'pending' FROM (${recipient} AND u.id=? AND NOT ${qualifyingRun()}) WHERE 1
      ON CONFLICT(user_id) DO UPDATE SET requested_at=excluded.requested_at,expires_at=excluded.expires_at,state='pending'
      WHERE garmin_first_report_alerts.expires_at<=excluded.requested_at`).bind(now,expires,id,now,now).run();
    if(result.meta.changes!==1 && await this.status(id)!=='requested')throw Error('ALERT_UNAVAILABLE');
  }

  async process() {
    if (!this.mail.isConfigured()) return;
    const now=this.now();
    await this.db.prepare('DELETE FROM garmin_first_report_alerts WHERE expires_at<=?').bind(now).run();
    const ready = `SELECT u.id,u.email,a.requested_at ${owners} JOIN garmin_first_report_alerts a ON a.user_id=u.id
      WHERE a.state='pending' AND a.expires_at>? AND ${consent} AND ${qualifyingRun(true)}`;
    const rows=await this.db.prepare(ready+' ORDER BY a.requested_at LIMIT 5').bind(now,now,now).all<{id:number;email:string;requested_at:string}>();
    for (const row of rows.results) {
      const check=await this.mail.checkCloudflareSuppression(row.email).catch(()=>({status:'unavailable'}));
      if (check.status!=='clear' && check.status!=='suppressed') continue;
      const at=this.now();
      const claim=await this.db.prepare(`UPDATE garmin_first_report_alerts SET state=?
        WHERE state='pending' AND user_id=? AND requested_at=? AND user_id IN
          (SELECT id FROM (${ready} AND u.id=? AND u.email=?))`)
        .bind(check.status==='clear'?'claimed':'blocked',row.id,row.requested_at,at,at,at,row.id,row.email).run();
      if (claim.meta.changes!==1 || check.status!=='clear') continue;
      // Do not retry ambiguous delivery. Never put activity details or sign-in credentials in the message.
      const sent=await this.mail.sendEmail({
        to:row.email,subject:'Your RunAnalytics report is ready',
        text:'Your report is ready. Open your private dashboard: https://aitracker.run/dashboard\n\nYou requested this one-time notification.',
        html:'<p>Your report is ready.</p><p><a href="https://aitracker.run/dashboard">Open your private dashboard</a></p><p>You requested this one-time notification.</p>'
      },1).catch(()=>false);
      await this.db.prepare("UPDATE garmin_first_report_alerts SET state=? WHERE user_id=? AND requested_at=? AND state='claimed'")
        .bind(sent?'sent':'failed',row.id,row.requested_at).run();
    }
  }
}

export async function activeAlerts(store:GarminStore) {
  if (!alertsEnabled()) return null;
  const {emailService} = await import('../services/email');
  return new FirstReportAlerts(store.db,emailService);
}

export function registerFirstReportAlerts(app:Express,deps:{authenticate:RequestHandler;store:()=>Promise<GarminStore>}) {
  app.post('/api/garmin/first-run-alert',deps.authenticate,async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    if (typeof req.body?.enabled!=='boolean') return res.sendStatus(400);
    const id=(req as any).user.id;
    try {
      if (!req.body.enabled) {
        await FirstReportAlerts.cancel((await deps.store()).db,id);
      } else {
        if (!alertsEnabled()) return res.sendStatus(404);
        const alerts=await activeAlerts(await deps.store());
        if (!alerts) return res.sendStatus(404);
        await alerts.request(id);
      }
      return res.json({requested:req.body.enabled});
    } catch { return res.status(409).json({message:'Cannot update the one-time notification. Refresh and try again.'}); }
  });
}
