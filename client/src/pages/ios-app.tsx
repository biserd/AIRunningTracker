import {useAuth} from '@/hooks/useAuth';
import {SEO} from '@/components/SEO';
import {IosAppContent} from '@shared/iosAppView';
import {getIosAppSchema,iosAppMeta,iosWebOfferFromQuotes} from '@shared/iosAppContent';
import {useQuery} from '@tanstack/react-query';
import {useWebIntroOfferWindow} from '@/hooks/useWebIntroOfferWindow';

export default function IosAppPage(){
 const {isAuthenticated}=useAuth();
 const launchWindow = useWebIntroOfferWindow();
 const {data} = useQuery({
  queryKey: ['/api/stripe/web-intro-offer', 'monthly'], enabled: launchWindow,
  queryFn: async () => {
   const response = await fetch('/api/stripe/web-intro-offer?billingPeriod=monthly');
   return response.ok ? response.json() : null;
  },
  staleTime: 60_000,
 });
 const offer = launchWindow && data ? iosWebOfferFromQuotes(data) : null;
 return <><SEO {...iosAppMeta} url={'https://aitracker.run'+iosAppMeta.path} ogImage={iosAppMeta.image} structuredData={getIosAppSchema(offer)}/><IosAppContent signedIn={isAuthenticated} webOffer={offer}/></>;
}
