import { render, screen } from '@testing-library/react';

import { RegistrationCampaignBanner } from '@/components/registration/RegistrationCampaignBanner';
import type { RegistrationCampaignView } from '@/lib/registration-campaign';

const campaign: RegistrationCampaignView = {
  id: 'campaign-1',
  organizationId: 'org-1',
  code: 'EARLYBIRD',
  name: 'Early bird',
  discountType: 'percentage',
  discountValue: 50,
  discountAmount: 200,
  finalAmount: 200,
  remaining: 28,
  maxRedemptions: 30,
  startDate: '',
  endDate: '',
  autoApply: true,
};

const holdWording = /spot is only held once proof of payment \(POP\) is uploaded/i;

describe('RegistrationCampaignBanner', () => {
  it('says a limited spot is held only once proof of payment is uploaded', () => {
    render(<RegistrationCampaignBanner campaign={campaign} />);

    expect(screen.getByText('28 spots left')).toBeInTheDocument();
    expect(screen.getByText(holdWording)).toBeInTheDocument();
  });

  it('omits the wording when the fee is waived, because there is nothing to pay', () => {
    render(<RegistrationCampaignBanner campaign={{ ...campaign, finalAmount: 0 }} />);

    expect(screen.queryByText(holdWording)).not.toBeInTheDocument();
  });

  it('omits the wording when the campaign has no spot limit', () => {
    render(<RegistrationCampaignBanner campaign={{ ...campaign, remaining: null }} />);

    expect(screen.queryByText(holdWording)).not.toBeInTheDocument();
  });
});
