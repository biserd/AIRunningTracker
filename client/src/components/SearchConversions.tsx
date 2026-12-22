import { useQuery } from "@tanstack/react-query";
import type { SearchGroup } from "@shared/searchTerms";

export function SearchConversions(){
  const {data,isError,isLoading}=useQuery<SearchGroup[]>({queryKey:["/api/admin/seo/conversions"],staleTime:60000});
  return <section aria-labelledby="search-paid" className="mt-6 p-5 bg-card rounded-xl border space-y-4">
    <h2 id="search-paid" className="text-xl font-semibold">Search to paying subscribers</h2>
    <p>Last 90 days of new web accounts. Tagged terms are campaign labels. Organic topics are based on the entry page, not the person’s search query.</p>
    {isLoading?<p role="status">Loading attribution…</p>:isError?<p role="alert">Attribution data unavailable.</p>:!data?.length?
      <p>No qualifying signups recorded yet. Existing customers are not backfilled.</p>:
      <div role="region" aria-label="Paid conversion by keyword" tabIndex={0} className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead><tr>{["Keyword or topic","Evidence","Signups","Paid","30-day rate"].map(x=><th className="p-2" key={x} scope="col">{x}</th>)}</tr></thead>
          <tbody>{data.map(g=><tr className="border-t" key={g.path+":"+g.channel+":"+g.keyword}>
            <td className="p-2"><a className="underline" href={g.path}>{g.keyword}</a><div className="break-all">{g.path}</div></td>
            <td className="p-2">{g.channel==="organic"?"Landing topic":g.keyword.startsWith("ai:")?"AI referral":"Tagged term"}</td>
            <td className="p-2">{g.signups}</td><td className="p-2">{g.paid}</td>
            <td className="p-2">{g.mature?(100*g.maturePaid/g.mature).toFixed(1)+"% ("+g.maturePaid+"/"+g.mature+")":"Pending"}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    <p className="text-sm">First qualifying visit in the signup tab. Paid means a positive live Stripe subscription invoice within 30 days, not a trial. Rates use only accounts at least 30 days old. This is acquisition, not net revenue or current membership.</p>
  </section>;
}
