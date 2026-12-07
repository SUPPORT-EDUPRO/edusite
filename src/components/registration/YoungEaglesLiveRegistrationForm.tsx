import { YoungEagles2027RegistrationPreview } from '@/components/registration/YoungEagles2027RegistrationPreview';
import { loadSiblingRegistrationCampaign } from '@/lib/load-registration-campaign';
import { getServiceRoleClient } from '@/lib/supabase';
import { loadActiveYoungEaglesEarlybirdCampaign } from '@/lib/young-eagles-earlybird-offer';
import { YOUNG_EAGLES_ORGANIZATION_ID } from '@/lib/young-eagles-registration';

export async function YoungEaglesLiveRegistrationForm() {
  const supabase = getServiceRoleClient();
  const [activeCampaign, siblingCampaign] = await Promise.all([
    loadActiveYoungEaglesEarlybirdCampaign(supabase),
    loadSiblingRegistrationCampaign(supabase, YOUNG_EAGLES_ORGANIZATION_ID),
  ]);

  return (
    <YoungEagles2027RegistrationPreview
      activeCampaign={activeCampaign}
      mode="live"
      organizationId={YOUNG_EAGLES_ORGANIZATION_ID}
      siblingCampaign={siblingCampaign}
    />
  );
}
