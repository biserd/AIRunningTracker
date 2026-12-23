import { useQuery } from "@tanstack/react-query";

const labels={accepted:"Emails accepted",delivered:"Delivered immediately",failed:"Unconfirmed / failed",
  clicks:"Unique link visitors",ios:"iOS opens",views:"Run summaries viewed",advanced:"Deeper analysis requested",
  trials:"Trials within 7 days",paid:"Paid within 30 days",unsubscribes:"Unsubscribes"};

export function PostRunEngagement(){
  const report=useQuery<Record<string,number>>({queryKey:["/api/admin/post-run"],staleTime:30000,retry:1});
  return <section aria-labelledby="recaps" className="my-5 rounded-xl border bg-white p-5">
    <h2 id="recaps" className="text-xl font-semibold">Post-Run Engagement</h2>
    <p className="text-sm text-slate-600">Strava recaps sent in the past 30 days. Tests and admins excluded.</p>
    {report.data ? <dl className="my-4 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
      {Object.entries(labels).map(([key,label])=><div key={key}>
        <dt className="text-sm text-slate-600">{label}</dt>
        <dd className="text-2xl font-semibold tabular-nums">{report.data[key]}</dd>
      </div>)}
    </dl> : <p role="status">{report.isError?"Report unavailable.":"Loading recap activity…"}</p>}
    <p className="text-sm text-slate-600">Accepted includes queued mail. Delivery counts only immediate provider confirmation. Engagement counts distinct signed-in runners, not raw clicks. Stripe and Apple outcomes follow a free runner’s recap view. Recent windows are incomplete; these are associations, not proof of impact.</p>
  </section>;
}
